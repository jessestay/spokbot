"""Worf server watch — proactive security watch for the Oracle server.

Phase 5 of the Worf data steward (stories US-DS-19..US-DS-24). Worf
detects and reports; it never remediates. All findings are metadata only:
a finding names a file, a line, a rule, a class, a count, an IP — never a
secret value.
"""

__version__ = "0.4.0"
SERVICE_NAME = "worf-server-watch"
