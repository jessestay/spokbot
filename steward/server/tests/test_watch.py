# test_watch.py - BDD/TDD suite for the Worf server watch (Phase 5).
# Written from the acceptance criteria in
# stories/server-watch-stories-2026-12-03.md (US-DS-19..US-DS-24).
# Synthetic fixtures only: no real hostnames beyond the configured public
# site name in URL strings, no real values. The planted fixture secret
# below must NEVER appear in any finding, report, or log the code emits.
#
# Usage:  python3 -m unittest discover -s tests -v   (from steward/server/)
# Exit code: unittest's (0 = all green).

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from worfwatch import config as wconfig
from worfwatch import findings as wfindings
from worfwatch import report as wreport
from worfwatch import scan_code, scan_machine, service, watch_logs

PLANTED_SECRET = "FIXTURE-SECRET-VALUE-1234"


def base_config(tmp):
    return {
        "version": 1,
        "host_label": "example-host",
        "state_dir": os.path.join(tmp, "state"),
        "service": {"bind": "127.0.0.1", "port": 23911},
        "assets": [
            {"key": "EXAMPLE_SITE", "class": "machine"},
            {"key": "EXAMPLE_CODE_ROOT", "class": "code"},
            {"key": "EXAMPLE_AUTH_LOG", "class": "attacks"},
        ],
        "sites": [{"name": "example", "base_url": "http://127.0.0.1:9"}],
        "probe_paths": scan_machine.DEFAULT_PROBE_PATHS,
        "expected_public_ports": [22, 80, 443],
        "sensitive_paths": [],
        "env_globs": [],
        "code_roots": [],
        "logs": {"auth_log": os.path.join(tmp, "auth.log"),
                 "caddy_journal_unit": "caddy", "window_hours": 6},
        "thresholds": {"probe_burst_per_ip": 50, "ssh_failures_per_ip": 20},
        "targets": [{"type": "file", "name": "Muse",
                     "path": os.path.join(tmp, "drop")}],
    }


class TestConfig(unittest.TestCase):
    def test_missing_config_fails_closed(self):
        with self.assertRaises(wconfig.ConfigError):
            wconfig.load_config("/nonexistent/watch.json")

    def test_malformed_config_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "watch.json")
            with open(p, "w") as fh:
                fh.write("{not json")
            with self.assertRaises(wconfig.ConfigError):
                wconfig.load_config(p)

    def test_config_missing_required_key_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "watch.json")
            with open(p, "w") as fh:
                json.dump({"version": 1}, fh)
            with self.assertRaises(wconfig.ConfigError):
                wconfig.load_config(p)

    def test_valid_config_loads(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "watch.json")
            with open(p, "w") as fh:
                json.dump(base_config(tmp), fh)
            cfg = wconfig.load_config(p)
            self.assertEqual(cfg["host_label"], "example-host")


class TestPorts(unittest.TestCase):
    SS = (
        "State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess\n"
        "LISTEN 0 4096 0.0.0.0:22 0.0.0.0:*\n"
        "LISTEN 0 511 127.0.0.1:3306 0.0.0.0:*\n"
        "LISTEN 0 4096 [::]:443 [::]:*\n"
        "LISTEN 0 4096 *:9999 *:*\n"
    )

    def test_parse_ss_listeners(self):
        listeners = scan_machine.parse_ss_listeners(self.SS)
        ports = {(l["address"], l["port"]) for l in listeners}
        self.assertIn(("0.0.0.0", 22), ports)
        self.assertIn(("127.0.0.1", 3306), ports)
        self.assertIn(("[::]", 443), ports)
        self.assertIn(("*", 9999), ports)

    def test_unexpected_public_port_is_a_finding(self):
        listeners = scan_machine.parse_ss_listeners(self.SS)
        inventory, found = scan_machine.check_ports(listeners, [22, 80, 443])
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].evidence["port"], 9999)
        # loopback listeners are inventoried but never findings
        self.assertTrue(any(i["port"] == 3306 for i in inventory))
        self.assertFalse(any(f.evidence.get("port") == 3306 for f in found))

    def test_expected_ports_produce_no_findings(self):
        listeners = scan_machine.parse_ss_listeners(self.SS)
        _, found = scan_machine.check_ports(listeners, [22, 443, 9999])
        self.assertEqual(found, [])

    def test_loopback_127_range_with_zone_suffix_is_not_public(self):
        # systemd-resolved stub listeners: 127.0.0.53%lo / 127.0.0.54 —
        # the whole 127.0.0.0/8 range is loopback (first live run,
        # Dec 3, 2026, flagged these as false positives).
        ss = ("LISTEN 0 4096 127.0.0.53%lo:53 0.0.0.0:*\n"
              "LISTEN 0 4096 127.0.0.54:53 0.0.0.0:*\n")
        listeners = scan_machine.parse_ss_listeners(ss)
        inventory, found = scan_machine.check_ports(listeners, [22])
        self.assertEqual(found, [])
        self.assertTrue(all(i["exposure"] == "loopback"
                            for i in inventory))


class TestPackages(unittest.TestCase):
    APT = (
        "Listing...\n"
        "bsdextrautils/noble-updates,noble-security 2.39.3-9ubuntu6.7 arm64 "
        "[upgradable from: 2.39.3-9ubuntu6.6]\n"
        "cloud-init/noble-updates 26.2-0ubuntu1~24.04.2 all "
        "[upgradable from: 26.1-0ubuntu1~24.04.1]\n"
        "openssl/noble-security 3.0.13-0ubuntu3.7 arm64 "
        "[upgradable from: 3.0.13-0ubuntu3.6]\n"
    )

    def test_parse_apt_marks_security_pocket(self):
        pkgs = scan_machine.parse_apt_upgradable(self.APT)
        by_name = {p["name"]: p for p in pkgs}
        self.assertTrue(by_name["bsdextrautils"]["security"])
        self.assertTrue(by_name["openssl"]["security"])
        self.assertFalse(by_name["cloud-init"]["security"])

    def test_security_updates_raise_one_finding(self):
        pkgs = scan_machine.parse_apt_upgradable(self.APT)
        found = scan_machine.check_packages(pkgs)
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].evidence["security_update_count"], 2)
        self.assertIn("openssl", found[0].evidence["packages"])

    def test_no_security_updates_no_finding(self):
        pkgs = scan_machine.parse_apt_upgradable(
            "cloud-init/noble-updates 1.0 all [upgradable from: 0.9]\n")
        self.assertEqual(scan_machine.check_packages(pkgs), [])


class TestFilePerms(unittest.TestCase):
    def test_world_readable_sensitive_file_is_a_finding(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "wp-config.php")
            with open(p, "w") as fh:
                fh.write("<?php // fixture\n")
            os.chmod(p, 0o644)
            found = scan_machine.check_file_perms([p])
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0].evidence["path"], p)
            self.assertNotIn("fixture", json.dumps(found[0].evidence))

    def test_owner_only_file_is_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "wp-config.php")
            with open(p, "w") as fh:
                fh.write("<?php\n")
            os.chmod(p, 0o600)
            self.assertEqual(scan_machine.check_file_perms([p]), [])

    def test_world_writable_is_high_severity(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "wp-config.php")
            with open(p, "w") as fh:
                fh.write("<?php\n")
            os.chmod(p, 0o666)
            found = scan_machine.check_file_perms([p])
            self.assertEqual(found[0].severity, "high")


class TestHttpExposure(unittest.TestCase):
    def test_200_on_probe_path_is_a_finding(self):
        def opener(url):
            return 200 if url.endswith("/.env") else 404
        found = scan_machine.check_http_exposure(
            "http://example.invalid", ["/.env", "/.git/config"], opener=opener)
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].severity, "high")
        self.assertEqual(found[0].evidence["path"], "/.env")
        self.assertEqual(found[0].evidence["status"], 200)

    def test_404s_are_clean(self):
        found = scan_machine.check_http_exposure(
            "http://example.invalid", ["/.env"], opener=lambda url: 404)
        self.assertEqual(found, [])

    def test_redirect_is_not_exposure(self):
        found = scan_machine.check_http_exposure(
            "http://example.invalid", ["/.env"], opener=lambda url: 301)
        self.assertEqual(found, [])

    def test_catch_all_site_is_not_exposure(self):
        # A catch-all site returns the identical page for every path
        # (first live run: jesse.fyi's link-in-bio render, Dec 3, 2026).
        def opener(url):
            return (200, 63818)
        found = scan_machine.check_http_exposure(
            "http://example.invalid", ["/.env", "/info.php"],
            opener=opener)
        self.assertEqual(found, [])

    def test_real_file_on_catch_all_host_is_exposure(self):
        def opener(url):
            if url.endswith("/.env"):
                return (200, 42)  # differs from the control page
            return (200, 63818)
        found = scan_machine.check_http_exposure(
            "http://example.invalid", ["/.env", "/info.php"],
            opener=opener)
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].evidence["path"], "/.env")

    def test_default_opener_against_local_server(self):
        # Integration: the REAL default opener (first live run errored on
        # every site — the redirect handler was never instantiated).
        import http.server
        import threading

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, fmt, *args):
                pass

            def do_GET(self):
                if self.path == "/.env":
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"fixture")
                elif self.path == "/old":
                    self.send_response(301)
                    self.send_header("Location", "/")
                    self.end_headers()
                else:
                    self.send_response(404)
                    self.end_headers()

        server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever,
                                  daemon=True)
        thread.start()
        try:
            base = "http://127.0.0.1:%d" % server.server_address[1]
            found = scan_machine.check_http_exposure(
                base, ["/.env", "/.git/config"])
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0].evidence["path"], "/.env")
            # a redirect through the real opener returns status + size
            status, _size = scan_machine._default_opener(base + "/old")
            self.assertEqual(status, 301)
        finally:
            server.shutdown()

    def test_default_probe_set_covers_attacker_paths(self):
        for path in ("/.env", "/.git/config", "/credentials.json",
                     "/k8s.yaml", "/nginx.conf", "/wp-config.php",
                     "/id_rsa", "/.aws/credentials"):
            self.assertIn(path, scan_machine.DEFAULT_PROBE_PATHS)


class TestCodeScan(unittest.TestCase):
    def _scan(self, tmp, name, body, mode=0o644):
        p = os.path.join(tmp, name)
        with open(p, "w") as fh:
            fh.write(body)
        os.chmod(p, mode)
        return scan_code.scan_file(p)

    def test_hardcoded_secret_flagged_by_class_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "a.php",
                               "<?php $api_key = '%s';\n" % PLANTED_SECRET)
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0].evidence["keyword_class"], "api_key")
            self.assertNotIn(PLANTED_SECRET, json.dumps(found[0].__dict__))

    def test_placeholder_literal_does_not_trip_secret_rule(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "a.php",
                               "<?php $password = 'example-password';\n")
            self.assertEqual(found, [])

    def test_variable_reference_does_not_trip_secret_rule(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "a.php",
                               "<?php $token = getenv('EXAMPLE_TOKEN');\n")
            self.assertEqual(found, [])

    def test_wp_debug_true_flagged(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "wp-config.php",
                               "<?php define( 'WP_DEBUG', true );\n")
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0].rule, "debug_enabled")

    def test_wp_debug_false_is_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "wp-config.php",
                               "<?php define( 'WP_DEBUG', false );\n")
            self.assertEqual(found, [])

    def test_superglobal_in_query_flagged(self):
        with tempfile.TemporaryDirectory() as tmp:
            body = ("<?php $r = $wpdb->query(\"DELETE FROM t WHERE id = \" "
                    ". $_GET['id']);\n")
            found = self._scan(tmp, "a.php", body)
            rules = [f.rule for f in found]
            self.assertIn("superglobal_in_query", rules)

    def test_prepared_statement_is_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            body = ("<?php $r = $wpdb->prepare(\"SELECT * FROM t WHERE id "
                    "= %d\", $id);\n")
            self.assertEqual(self._scan(tmp, "a.php", body), [])

    def test_eval_is_high_severity(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "a.php", "<?php eval($code);\n")
            self.assertEqual(len(found), 1)
            self.assertEqual(found[0].severity, "high")

    def test_world_writable_code_file_flagged(self):
        with tempfile.TemporaryDirectory() as tmp:
            found = self._scan(tmp, "a.php", "<?php // ok\n", mode=0o666)
            rules = [f.rule for f in found]
            self.assertIn("world_writable_code", rules)

    def test_scan_root_walks_and_reports_errors(self):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, "b.php"), "w") as fh:
                fh.write("<?php eval($x);\n")
            found, errors = scan_code.scan_root(tmp)
            self.assertEqual(len(found), 1)
            self.assertEqual(errors, [])
            found2, errors2 = scan_code.scan_root(os.path.join(tmp, "nope"))
            self.assertEqual(found2, [])
            self.assertEqual(len(errors2), 1)


class TestLogWatch(unittest.TestCase):
    AUTH = "\n".join(
        "Dec  3 10:00:0%d sshd[1]: Failed password for root from "
        "203.0.113.7 port 22 ssh2" % i for i in range(5))

    def test_auth_failures_counted_per_ip(self):
        counts = watch_logs.parse_auth_failures(self.AUTH.splitlines())
        self.assertEqual(counts["203.0.113.7"], 5)

    def test_bruteforce_threshold(self):
        counts = {"203.0.113.7": 25, "198.51.100.2": 3}
        found = watch_logs.check_attacks(counts, {}, {"ssh": 20, "probe": 50})
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].evidence["ip"], "203.0.113.7")
        self.assertEqual(found[0].evidence["count"], 25)

    def _caddy_line(self, ip, uri, cf_ip=None):
        headers = {}
        if cf_ip:
            headers["Cf-Connecting-Ip"] = [cf_ip]
        return json.dumps({
            "level": "warn", "logger": "http.handlers.reverse_proxy",
            "request": {"remote_ip": ip, "uri": uri, "headers": headers}})

    def test_caddy_probe_burst_uses_cf_connecting_ip(self):
        lines = [self._caddy_line("162.159.0.1", "/.env",
                                  cf_ip="203.0.113.9")] * 60
        counts = watch_logs.parse_caddy_probes(lines)
        self.assertEqual(counts["203.0.113.9"], 60)
        found = watch_logs.check_attacks({}, counts, {"ssh": 20, "probe": 50})
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0].evidence["ip"], "203.0.113.9")

    def test_normal_traffic_is_not_an_attack(self):
        lines = [self._caddy_line("162.159.0.1", "/index.php")] * 100
        counts = watch_logs.parse_caddy_probes(lines)
        self.assertEqual(counts, {})
        found = watch_logs.check_attacks({}, counts, {"ssh": 20, "probe": 50})
        self.assertEqual(found, [])

    def test_probe_path_matcher(self):
        for uri in ("/.env", "/foo/.env.local", "/.git/config",
                    "/wp-config.php.bak", "/a/credentials.json", "/k8s.yaml"):
            self.assertTrue(watch_logs.is_probe_path(uri), uri)
        for uri in ("/", "/index.php", "/wp-admin/", "/assets/env.js"):
            self.assertFalse(watch_logs.is_probe_path(uri), uri)


class TestReport(unittest.TestCase):
    def _report(self, tmp):
        checks = [{"name": "ports", "result": "ok", "findings": 0}]
        f = wfindings.Finding(
            id="F-0001", category="machine", severity="medium",
            title="Unexpected listening port", story="US-DS-20",
            evidence={"port": 9999, "address": "*"})
        return wfindings.build_report(
            host_label="example-host", run_id="run-1",
            generated_at="2026-12-03T00:00:00Z", checks=checks, findings=[f])

    def test_report_shape_and_counts(self):
        with tempfile.TemporaryDirectory() as tmp:
            rep = self._report(tmp)
            self.assertEqual(rep["summary"]["by_severity"]["medium"], 1)
            self.assertEqual(rep["findings"][0]["evidence"]["port"], 9999)
            json.dumps(rep)  # must be serializable

    def test_report_never_carries_planted_secret(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = os.path.join(tmp, "code")
            os.makedirs(root)
            with open(os.path.join(root, "a.php"), "w") as fh:
                fh.write("<?php $secret = '%s';\n" % PLANTED_SECRET)
            found, _ = scan_code.scan_root(root)
            rep = wfindings.build_report(
                host_label="h", run_id="r", generated_at="t",
                checks=[], findings=found)
            blob = json.dumps(rep) + wfindings.render_markdown(rep)
            self.assertNotIn(PLANTED_SECRET, blob)

    def test_file_target_delivery_writes_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = base_config(tmp)
            rep = self._report(tmp)
            results = wreport.deliver(rep, cfg)
            self.assertTrue(results[0]["delivered"])
            drop = os.path.join(tmp, "drop")
            files = os.listdir(drop)
            self.assertTrue(any(f.endswith(".json") for f in files))
            # on-box store also written
            store = os.path.join(tmp, "state", "findings")
            self.assertTrue(any(f.endswith(".json")
                                for f in os.listdir(store)))

    def test_webhook_target_delivery_posts_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = base_config(tmp)
            cfg["targets"] = [{"type": "webhook", "name": "spokbot",
                               "url": "http://127.0.0.1:1/hook"}]
            posted = {}

            def fake_post(url, payload, headers):
                posted["url"] = url
                posted["payload"] = payload
                return 200
            rep = self._report(tmp)
            results = wreport.deliver(rep, cfg, http_post=fake_post)
            self.assertTrue(results[0]["delivered"])
            self.assertEqual(posted["payload"]["report_id"],
                             rep["report_id"])

    def test_failed_delivery_is_recorded_not_raised(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = base_config(tmp)
            cfg["targets"] = [{"type": "webhook", "name": "Muse",
                               "url": "http://127.0.0.1:1/hook"}]

            def boom(url, payload, headers):
                raise OSError("connection refused")
            rep = self._report(tmp)
            results = wreport.deliver(rep, cfg, http_post=boom)
            self.assertFalse(results[0]["delivered"])
            self.assertIn("error", results[0])
            # on-box store remains the record of truth
            store = os.path.join(tmp, "state", "findings")
            self.assertTrue(os.listdir(store))


class TestServicePolicy(unittest.TestCase):
    def setUp(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.cfg = base_config(tmp)
        self.registry = {a["key"]: a["class"] for a in self.cfg["assets"]}

    def test_presence_registered_key(self):
        r = service.decide(self.registry, "presence_check",
                           "EXAMPLE_SITE", token_ok=True)
        self.assertEqual(r["status"], "done")
        self.assertTrue(r["present"])

    def test_presence_unregistered_key_blocked(self):
        r = service.decide(self.registry, "presence_check",
                           "NOPE", token_ok=True)
        self.assertEqual(r["status"], "blocked")
        self.assertEqual(r["reason"], "unregistered_key")

    def test_unauthenticated_blocked(self):
        r = service.decide(self.registry, "presence_check",
                           "EXAMPLE_SITE", token_ok=False)
        self.assertEqual(r["status"], "blocked")
        self.assertEqual(r["reason"], "unauthenticated")

    def test_list_classes_names_only(self):
        r = service.decide(self.registry, "list_classes", None, token_ok=True)
        self.assertEqual(r["status"], "done")
        self.assertIn("machine", r["classes"])
        self.assertIn("EXAMPLE_SITE", r["classes"]["machine"])


if __name__ == "__main__":
    unittest.main()
