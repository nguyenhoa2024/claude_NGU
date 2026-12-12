// device-daemon — Mốc 4
//
// HTTP server socket thuần:
//   GET  /          -> {"ok":true,...} (health)
//   GET  /snapshot  -> image/jpeg (ảnh màn hình; 503 nếu capture thất bại)
//   GET  /stream    -> multipart/x-mixed-replace (MJPEG ~15fps)
//   POST /tap       -> {"x":N,"y":N}                      tiêm chạm (HID)
//   POST /swipe     -> {"x1":N,"y1":N,"x2":N,"y2":N,"ms":N} tiêm vuốt (HID)
//   POST /key       -> {"key":"HOMEBUTTON|LOCK|VOLUME_UP|VOLUME_DOWN|MUTE|POWER"}
//   POST /text      -> {"text":"..."}                   gõ chữ (HID keyboard, ASCII)
//
// Capture ở Screen.m; tiêm HID ở Touch.m (đều private framework iOS).
// KHÔNG port-forward cổng 46960 ra WAN — chỉ LAN được phép.

#ifndef _GNU_SOURCE
#define _GNU_SOURCE   // strcasestr trên Linux (host smoke-test); Darwin không cần
#endif
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>
#include <signal.h>
#include <time.h>
#include <errno.h>
#include <sys/socket.h>
#include <netinet/in.h>

// Cài đặt ở Screen.m. Trả 0 nếu thành công; *out là JPEG malloc (caller free).
int dc_capture_jpeg(unsigned char **out, size_t *outlen, int maxWidth);
// Cài đặt ở Touch.m (Mốc 4). Trả 0 nếu gửi được sự kiện HID; <0 nếu lỗi.
int dc_touch_tap(double x, double y);
int dc_touch_swipe(double x1, double y1, double x2, double y2, int durationMs);
int dc_key(const char *name);
int dc_type_text(const char *utf8);
// Cài đặt ở Activator.m (Mốc 5). Daemon chỉ phục vụ khi đang entitled.
void dc_activator_start(void);
int  dc_entitlement_ok(void);
void dc_entitlement_status_json(char *out, size_t outsz);

#define PORT 46960
#define DC_VERSION "0.6.0"
#define STREAM_MAX_WIDTH 480      // hạ phân giải để mượt (Mốc 3)
#define STREAM_FRAME_US 66000     // ~15 fps

static void log_line(const char *msg) {
    time_t t = time(NULL);
    struct tm tm;
    char ts[32];
    localtime_r(&t, &tm);
    strftime(ts, sizeof ts, "%Y-%m-%d %H:%M:%S", &tm);
    fprintf(stderr, "[%s] devicecontrold: %s\n", ts, msg);
    fflush(stderr);
}

static int send_all(int fd, const void *buf, size_t len) {
    const char *p = (const char *)buf;
    size_t off = 0;
    while (off < len) {
        ssize_t w = send(fd, p + off, len - off, 0);
        if (w <= 0) return -1;
        off += (size_t)w;
    }
    return 0;
}

static void send_text(int fd, const char *status, const char *ctype, const char *body) {
    char hdr[512];
    int n = snprintf(hdr, sizeof hdr,
        "HTTP/1.1 %s\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %zu\r\n"
        "Connection: close\r\n"
        "Cache-Control: no-store\r\n\r\n",
        status, ctype, strlen(body));
    if (n > 0 && send_all(fd, hdr, (size_t)n) == 0) send_all(fd, body, strlen(body));
}

static void send_binary(int fd, const char *ctype, const unsigned char *data, size_t len) {
    char hdr[512];
    int n = snprintf(hdr, sizeof hdr,
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %zu\r\n"
        "Connection: close\r\n"
        "Cache-Control: no-store\r\n\r\n",
        ctype, len);
    if (n > 0 && send_all(fd, hdr, (size_t)n) == 0) send_all(fd, data, len);
}

// Trích path từ request line: "GET /snapshot?x=1 HTTP/1.1" -> "/snapshot"
static void get_path(const char *req, char *out, size_t outsz) {
    out[0] = '\0';
    const char *sp1 = strchr(req, ' ');
    if (!sp1) return;
    const char *start = sp1 + 1;
    const char *sp2 = strchr(start, ' ');
    if (!sp2) return;
    size_t len = (size_t)(sp2 - start);
    if (len >= outsz) len = outsz - 1;
    memcpy(out, start, len);
    out[len] = '\0';
    char *q = strchr(out, '?');
    if (q) *q = '\0';
}

// Trích method: "POST /tap HTTP/1.1" -> "POST"
static void get_method(const char *req, char *out, size_t outsz) {
    out[0] = '\0';
    const char *sp = strchr(req, ' ');
    if (!sp) return;
    size_t len = (size_t)(sp - req);
    if (len >= outsz) len = outsz - 1;
    memcpy(out, req, len);
    out[len] = '\0';
}

// Con trỏ tới body (sau "\r\n\r\n"); NULL nếu chưa có.
static const char *body_ptr(const char *req) {
    const char *p = strstr(req, "\r\n\r\n");
    return p ? p + 4 : NULL;
}

// Lấy số theo khoá JSON: json_num(body,"x",&v). Trả 0 nếu thấy.
static int json_num(const char *body, const char *key, double *out) {
    if (!body) return -1;
    char pat[48];
    snprintf(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(body, pat);
    if (!p) return -1;
    p = strchr(p + strlen(pat), ':');
    if (!p) return -1;
    p++;
    char *end = NULL;
    double v = strtod(p, &end);
    if (end == p) return -1;
    *out = v;
    return 0;
}

// Lấy chuỗi theo khoá JSON: json_str(body,"key",buf,sz). Trả 0 nếu thấy.
static int json_str(const char *body, const char *key, char *out, size_t outsz) {
    out[0] = '\0';
    if (!body) return -1;
    char pat[48];
    snprintf(pat, sizeof pat, "\"%s\"", key);
    const char *p = strstr(body, pat);
    if (!p) return -1;
    p = strchr(p + strlen(pat), ':');
    if (!p) return -1;
    p = strchr(p, '"');
    if (!p) return -1;
    p++;
    // Giải mã chuỗi JSON (xử lý escape) tới dấu " chưa escape.
    size_t o = 0;
    for (; *p && o + 1 < outsz; p++) {
        if (*p == '"') { out[o] = '\0'; return 0; }
        if (*p == '\\' && p[1]) {
            p++;
            switch (*p) {
                case 'n': out[o++] = '\n'; break;
                case 't': out[o++] = '\t'; break;
                case 'r': out[o++] = '\r'; break;
                case '"': out[o++] = '"';  break;
                case '\\': out[o++] = '\\'; break;
                case '/': out[o++] = '/';  break;
                default: out[o++] = *p;    break; // giữ nguyên ký tự theo sau dấu backslash
            }
        } else {
            out[o++] = *p;
        }
    }
    out[o] = '\0';
    return 0; // chuỗi bị cắt do hết buffer/thiếu " -> vẫn trả phần đọc được
}

// Mốc 3: đẩy khung JPEG liên tục dạng multipart/x-mixed-replace (MJPEG).
// Trình duyệt render thẳng bằng <img src="/stream">. Dừng khi client ngắt.
static void stream_mjpeg(int fd) {
    static const char *hdr =
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: multipart/x-mixed-replace; boundary=frame\r\n"
        "Connection: close\r\n"
        "Cache-Control: no-store\r\n"
        "Pragma: no-cache\r\n\r\n";
    if (send_all(fd, hdr, strlen(hdr)) != 0) return;

    int fails = 0;
    for (;;) {
        unsigned char *jpg = NULL;
        size_t jlen = 0;
        if (dc_capture_jpeg(&jpg, &jlen, STREAM_MAX_WIDTH) == 0 && jpg && jlen > 0) {
            fails = 0;
            char part[128];
            int pn = snprintf(part, sizeof part,
                "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %zu\r\n\r\n", jlen);
            if (pn <= 0 || send_all(fd, part, (size_t)pn) != 0) { free(jpg); break; }
            if (send_all(fd, jpg, jlen) != 0) { free(jpg); break; }
            if (send_all(fd, "\r\n", 2) != 0) { free(jpg); break; }
            free(jpg);
        } else {
            if (jpg) free(jpg);
            if (++fails > 30) break;   // ~2s capture lỗi liên tục -> ngừng
        }
        usleep(STREAM_FRAME_US);
    }
}

// Phản hồi JSON ngắn cho các route điều khiển.
static void reply_ok(int fd) {
    send_text(fd, "200 OK", "application/json", "{\"ok\":true}");
}
static void reply_err(int fd, const char *status, const char *code) {
    char body[128];
    snprintf(body, sizeof body, "{\"ok\":false,\"error\":\"%s\"}", code);
    send_text(fd, status, "application/json", body);
}

static void handle_client(int fd) {
    char buf[4096];
    size_t total = 0;
    // Đọc tới khi có đủ header (và body nếu Content-Length), trong giới hạn buffer.
    for (;;) {
        ssize_t n = recv(fd, buf + total, sizeof(buf) - 1 - total, 0);
        if (n <= 0) break;
        total += (size_t)n;
        buf[total] = '\0';
        const char *hdr_end = strstr(buf, "\r\n\r\n");
        if (hdr_end) {
            const char *cl = strcasestr(buf, "content-length:");
            size_t want = cl ? (size_t)strtol(cl + 15, NULL, 10) : 0;
            size_t have = total - (size_t)((hdr_end + 4) - buf);
            if (have >= want) break;        // đã đủ body
        }
        if (total >= sizeof(buf) - 1) break; // tránh tràn
    }
    if (total == 0) return;

    char method[8], path[256];
    get_method(buf, method, sizeof method);
    get_path(buf, path, sizeof path);
    const char *body = body_ptr(buf);

    // ---- POST: điều khiển (tiêm HID, Mốc 4) ----
    if (strcmp(method, "POST") == 0) {
        // Mốc 5: mọi điều khiển đều yêu cầu entitlement hợp lệ.
        if (!dc_entitlement_ok()) { reply_err(fd, "403 Forbidden", "not_entitled"); return; }
        if (strcmp(path, "/tap") == 0) {
            double x, y;
            if (json_num(body, "x", &x) != 0 || json_num(body, "y", &y) != 0) { reply_err(fd, "400 Bad Request", "bad_body"); return; }
            if (dc_touch_tap(x, y) == 0) reply_ok(fd); else reply_err(fd, "503 Service Unavailable", "inject_failed");
            return;
        }
        if (strcmp(path, "/swipe") == 0) {
            double x1, y1, x2, y2, ms = 200;
            if (json_num(body, "x1", &x1) != 0 || json_num(body, "y1", &y1) != 0 ||
                json_num(body, "x2", &x2) != 0 || json_num(body, "y2", &y2) != 0) { reply_err(fd, "400 Bad Request", "bad_body"); return; }
            json_num(body, "ms", &ms);
            if (dc_touch_swipe(x1, y1, x2, y2, (int)ms) == 0) reply_ok(fd); else reply_err(fd, "503 Service Unavailable", "inject_failed");
            return;
        }
        if (strcmp(path, "/key") == 0) {
            char key[32];
            if (json_str(body, "key", key, sizeof key) != 0) { reply_err(fd, "400 Bad Request", "bad_body"); return; }
            int rc = dc_key(key);
            if (rc == 0) reply_ok(fd);
            else if (rc == -2) reply_err(fd, "400 Bad Request", "unsupported_key");
            else reply_err(fd, "503 Service Unavailable", "inject_failed");
            return;
        }
        if (strcmp(path, "/text") == 0) {
            char text[2048];
            if (json_str(body, "text", text, sizeof text) != 0 || text[0] == '\0') { reply_err(fd, "400 Bad Request", "bad_body"); return; }
            int rc = dc_type_text(text);
            if (rc == 0) reply_ok(fd);
            else if (rc == -2) reply_err(fd, "400 Bad Request", "unsupported_char"); // vd. ký tự non-ASCII
            else reply_err(fd, "503 Service Unavailable", "inject_failed");
            return;
        }
        reply_err(fd, "404 Not Found", "unknown_route");
        return;
    }

    if (strcmp(path, "/status") == 0) {
        char st[256];
        dc_entitlement_status_json(st, sizeof st);
        send_text(fd, "200 OK", "application/json", st);
        return;
    }

    if (strcmp(path, "/stream") == 0) {
        if (!dc_entitlement_ok()) { reply_err(fd, "403 Forbidden", "not_entitled"); return; }
        stream_mjpeg(fd);
        return;
    }

    if (strcmp(path, "/snapshot") == 0) {
        if (!dc_entitlement_ok()) { reply_err(fd, "403 Forbidden", "not_entitled"); return; }
        unsigned char *jpg = NULL;
        size_t jlen = 0;
        if (dc_capture_jpeg(&jpg, &jlen, 0) == 0 && jpg && jlen > 0) {
            send_binary(fd, "image/jpeg", jpg, jlen);
            free(jpg);
        } else {
            if (jpg) free(jpg);
            send_text(fd, "503 Service Unavailable", "application/json",
                      "{\"ok\":false,\"error\":\"capture_failed\"}");
        }
        return;
    }

    send_text(fd, "200 OK", "application/json",
        "{\"ok\":true,\"service\":\"devicecontrold\",\"stage\":\"milestone-5\","
        "\"version\":\"" DC_VERSION "\",\"endpoints\":[\"/\",\"/status\",\"/snapshot\",\"/stream\",\"/tap\",\"/swipe\",\"/key\",\"/text\"]}");
}

int main(void) {
    signal(SIGPIPE, SIG_IGN);

    // Mốc 5: khởi động client Activator (lấy & làm mới entitlement ở thread nền).
    dc_activator_start();

    int srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv < 0) { log_line("socket() failed"); return 1; }

    int one = 1;
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof addr);
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(PORT);

    if (bind(srv, (struct sockaddr *)&addr, sizeof addr) < 0) {
        log_line("bind() failed (cổng đang bận?)");
        return 1;
    }
    if (listen(srv, 16) < 0) { log_line("listen() failed"); return 1; }
    log_line("listening on 0.0.0.0:46960 (milestone-5: entitlement-gated snapshot/stream/tap/swipe/key/text)");

    for (;;) {
        int fd = accept(srv, NULL, NULL);
        if (fd < 0) {
            if (errno == EINTR) continue;
            break;
        }
        handle_client(fd);
        close(fd);
    }
    close(srv);
    return 0;
}
