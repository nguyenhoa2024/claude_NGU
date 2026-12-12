/**
 * Network-target validation (SSRF defense-in-depth).
 *
 * The server makes outbound HTTP requests to device IPs and scans subnet
 * prefixes that staff supply (device register/update, discovery, live-screen
 * snapshot/stream/control). Those values must be constrained to private LAN
 * ranges so a malicious or compromised staff account cannot steer the server at
 * loopback, cloud-metadata (169.254.169.254), or arbitrary public hosts.
 *
 * Allowed: RFC1918 private IPv4 only — 10/8, 172.16/12, 192.168/16.
 * Blocked: loopback, link-local, multicast, 0.0.0.0, public, malformed.
 */

/** Parse a dotted IPv4 into its four octets, or null if malformed / out of range. */
export function parseIPv4(ip: string): [number, number, number, number] | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const o = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as [number, number, number, number];
  if (o.some((n) => n < 0 || n > 255)) return null;
  return o;
}

/** True only for a well-formed IPv4 inside an RFC1918 private range. */
export function isPrivateLanIPv4(ip: string): boolean {
  const o = parseIPv4(ip);
  if (!o) return false;
  const [a, b] = o;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/** True for a "A.B.C" /24 prefix whose host range lies in a private LAN range. */
export function isPrivateSubnetPrefix(prefix: string): boolean {
  return /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(prefix) && isPrivateLanIPv4(`${prefix}.1`);
}
