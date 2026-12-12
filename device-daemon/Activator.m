// Activator.m — Mốc 5: daemon tự lấy & xác minh ENTITLEMENT từ sever Activator.
//
// Mục tiêu: daemon CHỈ bật capture/điều khiển khi đang giữ một "entitlement" (ENT)
// hợp lệ, ngắn hạn, do sever ký bằng RSA-2048 / RSASSA-PSS (PS256). Nhờ vậy dù ai
// gọi thẳng cổng 46960 trên LAN, thiết bị không có license hợp lệ vẫn bị từ chối.
//
// Luồng (chạy ở 1 pthread nền):
//   1) GET  {SERVER}/api/activator/pubkey   -> cache public key (SPKI PEM) theo kid
//   2) POST {SERVER}/api/activator/activate -> nhận token ENT + revalidateInSeconds
//   3) Xác minh chữ ký PS256 (SecKeyVerifySignature) + exp + ràng buộc thiết bị (dev)
//   4) Lưu ENT; ngủ tới ~1/2 vòng đời rồi POST /validate để làm mới
//   Lỗi -> giữ trạng thái "chưa entitled", thử lại có backoff. KHÔNG giả lập hợp lệ.
//
// ⚠️ PHẦN iOS: dùng Foundation (NSURLSession) + Security.framework (đều PUBLIC API),
// nên không build/chạy ở server Linux của dự án; host dùng stub. Chữ ký PS256 trùng
// đúng thuật toán sever (backend/activator.crypto.ts) — đã kiểm bằng Node (xem README).

#import <Foundation/Foundation.h>
#import <Security/Security.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

// ---- Trạng thái entitlement (bảo vệ bằng mutex) ----
static pthread_mutex_t g_lock = PTHREAD_MUTEX_INITIALIZER;
static long   g_ent_exp      = 0;   // epoch giây; 0 = chưa có
static char   g_ent_product[64] = {0};
static int    g_started      = 0;

// ---- Cấu hình (env, set trong LaunchDaemon plist) ----
static NSString *cfg_server(void) {
    const char *s = getenv("DC_SERVER_URL");
    // Mặc định trỏ sever LAN hiện dùng (cổng 8000); đổi qua DC_SERVER_URL ở plist.
    return s && *s ? [NSString stringWithUTF8String:s] : @"http://192.168.6.254:8000";
}
static NSString *cfg_license(void) {
    const char *s = getenv("DC_LICENSE_KEY");
    return s && *s ? [NSString stringWithUTF8String:s] : nil;
}

// Device binding id ổn định: ưu tiên DC_DEVICE_ID; nếu không, sinh UUID và lưu file.
static NSString *cfg_device_id(void) {
    const char *s = getenv("DC_DEVICE_ID");
    if (s && *s) return [NSString stringWithUTF8String:s];
    NSArray *paths = @[@"/var/jb/etc/devicecontrold.deviceid", @"/etc/devicecontrold.deviceid"];
    for (NSString *p in paths) {
        NSString *v = [NSString stringWithContentsOfFile:p encoding:NSUTF8StringEncoding error:nil];
        if (v.length) return [v stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    }
    NSString *id_ = [[NSUUID UUID] UUIDString];
    for (NSString *p in paths) {
        if ([id_ writeToFile:p atomically:YES encoding:NSUTF8StringEncoding error:nil]) break;
    }
    return id_;
}

static NSString *rand_nonce(void) {
    uint8_t b[16];
    arc4random_buf(b, sizeof b);
    NSMutableString *s = [NSMutableString stringWithCapacity:32];
    for (int i = 0; i < 16; i++) [s appendFormat:@"%02x", b[i]];
    return s;
}

// ---- base64url decode -> NSData ----
static NSData *b64url_decode(NSString *s) {
    NSMutableString *m = [s mutableCopy];
    [m replaceOccurrencesOfString:@"-" withString:@"+" options:0 range:NSMakeRange(0, m.length)];
    [m replaceOccurrencesOfString:@"_" withString:@"/" options:0 range:NSMakeRange(0, m.length)];
    while (m.length % 4) [m appendString:@"="];
    return [[NSData alloc] initWithBase64EncodedString:m options:0];
}

// ---- HTTP đồng bộ (chạy trong thread nền) ----
static NSData *http_sync(NSString *method, NSString *url, NSData *body, long *statusOut) {
    __block NSData *out = nil; __block long status = 0;
    dispatch_semaphore_t sem = dispatch_semaphore_create(0);
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:[NSURL URLWithString:url]];
    req.HTTPMethod = method;
    req.timeoutInterval = 12;
    if (body) {
        req.HTTPBody = body;
        [req setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    }
    NSURLSessionDataTask *t = [[NSURLSession sharedSession] dataTaskWithRequest:req
        completionHandler:^(NSData *data, NSURLResponse *resp, NSError *err) {
            if (!err && [resp isKindOfClass:[NSHTTPURLResponse class]]) {
                status = (long)[(NSHTTPURLResponse *)resp statusCode];
                out = data;
            }
            dispatch_semaphore_signal(sem);
        }];
    [t resume];
    dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(15 * NSEC_PER_SEC)));
    if (statusOut) *statusOut = status;
    return out;
}

// ---- SPKI (PEM "PUBLIC KEY") -> PKCS#1 RSAPublicKey DER (SecKeyCreateWithData cần PKCS#1) ----
static NSData *pem_spki_to_pkcs1(NSString *pem) {
    NSMutableString *b64 = [NSMutableString string];
    for (NSString *line in [pem componentsSeparatedByCharactersInSet:[NSCharacterSet newlineCharacterSet]]) {
        if ([line hasPrefix:@"-----"]) continue;
        [b64 appendString:[line stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]]];
    }
    NSData *spki = [[NSData alloc] initWithBase64EncodedString:b64 options:0];
    if (!spki) return nil;
    const uint8_t *d = spki.bytes; NSUInteger n = spki.length, i = 0;
    // SEQUENCE
    if (i >= n || d[i++] != 0x30) return nil;
    if (i >= n) return nil; if (d[i] & 0x80) { int k = d[i++] & 0x7f; i += k; } else i++;
    // AlgorithmIdentifier SEQUENCE — bỏ qua trọn vẹn
    if (i >= n || d[i++] != 0x30) return nil;
    if (i >= n) return nil; NSUInteger algLen; if (d[i] & 0x80) { int k = d[i++] & 0x7f; algLen = 0; while (k--) algLen = (algLen << 8) | d[i++]; } else algLen = d[i++];
    i += algLen;
    // BIT STRING
    if (i >= n || d[i++] != 0x03) return nil;
    if (i >= n) return nil; if (d[i] & 0x80) { int k = d[i++] & 0x7f; i += k; } else i++;
    if (i >= n || d[i++] != 0x00) return nil; // unused-bits byte
    if (i > n) return nil;
    return [spki subdataWithRange:NSMakeRange(i, n - i)];
}

// ---- Xác minh token ENT: trả 1 nếu chữ ký + exp + dev hợp lệ ----
static int verify_entitlement(NSString *token, NSDictionary *pubByKid, NSString *deviceId,
                              long *expOut, char *productOut, size_t productSz) {
    NSArray *parts = [token componentsSeparatedByString:@"."];
    if (parts.count != 3) return 0;
    NSString *h = parts[0], *p = parts[1], *s = parts[2];

    NSData *hd = b64url_decode(h); if (!hd) return 0;
    NSDictionary *header = [NSJSONSerialization JSONObjectWithData:hd options:0 error:nil];
    NSString *kid = header[@"kid"];
    if (![header[@"alg"] isEqual:@"PS256"] || !kid) return 0;
    NSString *pem = pubByKid[kid];
    if (!pem) return 0;

    NSData *pkcs1 = pem_spki_to_pkcs1(pem); if (!pkcs1) return 0;
    NSDictionary *attrs = @{ (id)kSecAttrKeyType: (id)kSecAttrKeyTypeRSA,
                             (id)kSecAttrKeyClass: (id)kSecAttrKeyClassPublic };
    SecKeyRef pub = SecKeyCreateWithData((__bridge CFDataRef)pkcs1, (__bridge CFDictionaryRef)attrs, NULL);
    if (!pub) return 0;

    NSString *signingInput = [NSString stringWithFormat:@"%@.%@", h, p];
    NSData *signed_ = [signingInput dataUsingEncoding:NSASCIIStringEncoding];
    NSData *sig = b64url_decode(s);
    int ok = 0;
    if (signed_ && sig) {
        ok = SecKeyVerifySignature(pub, kSecKeyAlgorithmRSASignatureMessagePSSSHA256,
                                   (__bridge CFDataRef)signed_, (__bridge CFDataRef)sig, NULL) ? 1 : 0;
    }
    CFRelease(pub);
    if (!ok) return 0;

    // Chữ ký đạt -> kiểm claims: exp còn hạn & dev khớp thiết bị.
    NSData *pd = b64url_decode(p); if (!pd) return 0;
    NSDictionary *claims = [NSJSONSerialization JSONObjectWithData:pd options:0 error:nil];
    if (![claims isKindOfClass:[NSDictionary class]]) return 0;
    long exp = [claims[@"exp"] longValue];
    long now = (long)time(NULL);
    if (exp <= now + 5) return 0; // hết hạn (có biên nhỏ)
    NSString *dev = claims[@"dev"];
    if (dev && deviceId && ![dev isEqualToString:deviceId]) return 0; // sai thiết bị
    if (expOut) *expOut = exp;
    if (productOut) { NSString *pr = claims[@"product"] ?: @""; strlcpy(productOut, pr.UTF8String ?: "", productSz); }
    return 1;
}

static NSDictionary *fetch_pubkeys(NSString *server) {
    long st = 0;
    NSData *d = http_sync(@"GET", [server stringByAppendingString:@"/api/activator/pubkey"], nil, &st);
    if (st != 200 || !d) return nil;
    NSDictionary *j = [NSJSONSerialization JSONObjectWithData:d options:0 error:nil];
    NSMutableDictionary *byKid = [NSMutableDictionary dictionary];
    for (NSDictionary *k in j[@"keys"]) {
        if (k[@"kid"] && k[@"publicKeyPem"]) byKid[k[@"kid"]] = k[@"publicKeyPem"];
    }
    return byKid.count ? byKid : nil;
}

// POST activate hoặc validate; trả token ENT (hoặc nil) + *revalidate.
static NSString *post_token(NSString *server, NSString *path, NSDictionary *payload, long *revalidate) {
    NSData *body = [NSJSONSerialization dataWithJSONObject:payload options:0 error:nil];
    long st = 0;
    NSData *d = http_sync(@"POST", [server stringByAppendingString:path], body, &st);
    if (st != 200 || !d) return nil;
    NSDictionary *j = [NSJSONSerialization JSONObjectWithData:d options:0 error:nil];
    if (revalidate) { long r = [j[@"revalidateInSeconds"] longValue]; *revalidate = r > 0 ? r : 3600; }
    return j[@"entitlement"];
}

static void *activator_thread(void *arg) {
    (void)arg;
    @autoreleasepool {
        NSString *server = cfg_server();
        NSString *license = cfg_license();
        NSString *deviceId = cfg_device_id();
        if (!license) {
            NSLog(@"[activator] DC_LICENSE_KEY chưa đặt -> daemon giữ trạng thái CHƯA entitled");
            return NULL;
        }
        int backoff = 5;
        NSString *currentToken = nil;
        for (;;) {
            @autoreleasepool {
                NSDictionary *pub = fetch_pubkeys(server);
                long reval = 3600; NSString *token = nil;
                if (pub) {
                    if (currentToken) {
                        token = post_token(server, @"/api/activator/validate",
                            @{ @"entitlement": currentToken, @"nonce": rand_nonce(),
                               @"timestamp": @((long)time(NULL)) }, &reval);
                    }
                    if (!token) {
                        token = post_token(server, @"/api/activator/activate",
                            @{ @"licenseKey": license, @"deviceBindingId": deviceId,
                               @"deviceName": @"devicecontrold", @"clientVersion": @"daemon",
                               @"nonce": rand_nonce(), @"timestamp": @((long)time(NULL)) }, &reval);
                    }
                }
                long exp = 0; char product[64] = {0};
                if (token && verify_entitlement(token, pub, deviceId, &exp, product, sizeof product)) {
                    pthread_mutex_lock(&g_lock);
                    g_ent_exp = exp;
                    strlcpy(g_ent_product, product, sizeof g_ent_product);
                    pthread_mutex_unlock(&g_lock);
                    currentToken = token;
                    backoff = 5;
                    long sleepFor = reval / 2; if (sleepFor < 30) sleepFor = 30;
                    NSLog(@"[activator] entitled tới exp=%ld, làm mới sau %lds", exp, sleepFor);
                    sleep((unsigned)sleepFor);
                } else {
                    pthread_mutex_lock(&g_lock);
                    g_ent_exp = 0; g_ent_product[0] = '\0';
                    pthread_mutex_unlock(&g_lock);
                    currentToken = nil;
                    NSLog(@"[activator] chưa entitled (lỗi mạng/license) -> thử lại sau %ds", backoff);
                    sleep((unsigned)backoff);
                    backoff = backoff < 300 ? backoff * 2 : 300;
                }
            }
        }
    }
    return NULL;
}

// ---- API cho main.m ----
void dc_activator_start(void) {
    if (g_started) return;
    g_started = 1;
    pthread_t th;
    pthread_create(&th, NULL, activator_thread, NULL);
    pthread_detach(th);
}

int dc_entitlement_ok(void) {
    pthread_mutex_lock(&g_lock);
    long exp = g_ent_exp;
    pthread_mutex_unlock(&g_lock);
    return (exp > (long)time(NULL)) ? 1 : 0;
}

// Viết JSON trạng thái vào out (cho GET /status).
void dc_entitlement_status_json(char *out, size_t outsz) {
    pthread_mutex_lock(&g_lock);
    long exp = g_ent_exp; char prod[64]; strlcpy(prod, g_ent_product, sizeof prod);
    pthread_mutex_unlock(&g_lock);
    long now = (long)time(NULL);
    int entitled = exp > now;
    snprintf(out, outsz,
        "{\"entitled\":%s,\"product\":\"%s\",\"exp\":%ld,\"secondsLeft\":%ld}",
        entitled ? "true" : "false", prod, exp, entitled ? (exp - now) : 0);
}
