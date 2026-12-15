"""Watch config loading — fail closed (design agreements, Dec 3, 2026).

A missing or malformed config raises ConfigError; the runner records a
blocked run and never scans with guessed scope.
"""

import json
import os

REQUIRED_KEYS = ("version", "host_label", "state_dir", "assets", "sites",
                 "thresholds", "targets")


class ConfigError(Exception):
    pass


def load_config(path):
    if not os.path.isfile(path):
        raise ConfigError("config_not_found: %s" % path)
    try:
        with open(path, "r", encoding="utf-8") as fh:
            cfg = json.load(fh)
    except (OSError, ValueError) as exc:
        raise ConfigError("config_unreadable: %s" % exc.__class__.__name__)
    if not isinstance(cfg, dict):
        raise ConfigError("config_not_an_object")
    for key in REQUIRED_KEYS:
        if key not in cfg:
            raise ConfigError("config_missing_key: %s" % key)
    cfg.setdefault("service", {"bind": "127.0.0.1", "port": 23911})
    cfg.setdefault("probe_paths", None)  # scanner default applies
    cfg.setdefault("expected_public_ports", [])
    cfg.setdefault("sensitive_paths", [])
    cfg.setdefault("env_globs", [])
    cfg.setdefault("code_roots", [])
    cfg.setdefault("logs", {})
    return cfg
