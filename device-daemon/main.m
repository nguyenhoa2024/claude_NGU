// device-daemon — Mốc 2
//
// HTTP server socket thuần:
//   GET /          -> {"ok":true,...} (health)
//   GET /snapshot  -> image/jpeg (ảnh màn hình; 503 nếu capture thất bại)
//
// Capture nằm ở Screen.m (private framework iOS). Mốc 3 sẽ thêm WS stream;
// Mốc 4 thêm tiêm chạm. KHÔNG port-forward cổng 46960 ra WAN.

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <signal.h>
#include <time.h>
#include <errno.h>
#include <sys/socket.h>
#include <netinet/in.h>

// Cài đặt ở Screen.m. Trả 0 nếu thành công; *out là JPEG malloc (caller free).
int dc_capture_jpeg(unsigned char **out, size_t *outlen, int maxWidth);

#define PORT 46960
#define DC_VERSION "0.3.0"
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

static void handle_client(int fd) {
    char buf[2048];
    ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
    if (n <= 0) return;
    buf[n] = '\0';

    char path[256];
    get_path(buf, path, sizeof path);

    if (strcmp(path, "/stream") == 0) {
        stream_mjpeg(fd);
        return;
    }

    if (strcmp(path, "/snapshot") == 0) {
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
        "{\"ok\":true,\"service\":\"devicecontrold\",\"stage\":\"milestone-3\","
        "\"version\":\"" DC_VERSION "\",\"endpoints\":[\"/\",\"/snapshot\",\"/stream\"]}");
}

int main(void) {
    signal(SIGPIPE, SIG_IGN);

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
    log_line("listening on 0.0.0.0:46960 (milestone-3: /snapshot + /stream)");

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
