// device-daemon — Mốc 1 "hello daemon"
//
// HTTP server tối giản bằng socket POSIX thuần (KHÔNG phụ thuộc thư viện ngoài),
// trả về {"ok":true} cho mọi request GET. Mục tiêu Mốc 1: chứng minh toàn chuỗi
// build .deb -> cài -> LaunchDaemon tự chạy sau boot -> gọi được qua LAN.
//
// Các mốc sau (xem docs/TIPA-BUILD-GUIDE.md):
//   Mốc 2: /snapshot (CARenderServerRenderDisplay + IOSurface -> JPEG)
//   Mốc 3: WebSocket stream MJPEG/H.264
//   Mốc 4: tiêm chạm/phím qua IOKit HID
//
// Cổng 46960 (tránh 46952 của XXTouch). KHÔNG port-forward cổng này ra WAN.

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <signal.h>
#include <time.h>
#include <errno.h>
#include <sys/socket.h>
#include <netinet/in.h>

#define PORT 46960
#define DC_VERSION "0.1.0"

static void log_line(const char *msg) {
    time_t t = time(NULL);
    struct tm tm;
    char ts[32];
    localtime_r(&t, &tm);
    strftime(ts, sizeof ts, "%Y-%m-%d %H:%M:%S", &tm);
    fprintf(stderr, "[%s] devicecontrold: %s\n", ts, msg);
    fflush(stderr);
}

static void handle_client(int fd) {
    char buf[2048];
    // Đọc phần đầu request để phía client gửi xong (Mốc 1 không cần parse).
    ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
    (void)n;

    const char *body =
        "{\"ok\":true,\"service\":\"devicecontrold\",\"stage\":\"milestone-1\","
        "\"version\":\"" DC_VERSION "\"}";
    char resp[512];
    int len = snprintf(resp, sizeof resp,
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: application/json\r\n"
        "Content-Length: %zu\r\n"
        "Connection: close\r\n"
        "Cache-Control: no-store\r\n"
        "\r\n%s",
        strlen(body), body);

    ssize_t off = 0;
    while (off < len) {
        ssize_t w = send(fd, resp + off, (size_t)(len - off), 0);
        if (w <= 0) break;
        off += w;
    }
}

int main(void) {
    signal(SIGPIPE, SIG_IGN); // tránh chết khi client ngắt giữa chừng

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
    log_line("listening on 0.0.0.0:46960");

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
