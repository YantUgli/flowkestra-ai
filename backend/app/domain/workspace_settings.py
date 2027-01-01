"""1:1 port of convex/lib/workspace_settings.ts."""
from copy import deepcopy
from typing import Any

SHOW_LOUNGE_MODULE = False

DEFAULT_ENABLED_MODULES: dict[str, bool] = {
    "marketing": True,
    "creativeSocial": True,
    "salesOps": True,
    "backOffice": True,
    "lounge": SHOW_LOUNGE_MODULE,
}

WORKSPACE_MODULE_CATALOG: dict[str, list[dict[str, str]]] = {
    "marketing": [
        {"key": "overview", "label": "Overview", "hint": "Marketing summary & quick actions"},
        {"key": "foundations", "label": "Strategy Room", "hint": "Positioning & Marketing Playbook"},
        {"key": "campaigns", "label": "Campaigns", "hint": "Funnel plans, briefs & live results"},
        {"key": "links", "label": "Links", "hint": "WhatsApp rotator & tracking links"},
        {"key": "forms", "label": "Forms", "hint": "Lead capture forms"},
        {"key": "chatbots", "label": "AI Chatbot", "hint": "Website chat assistant"},
        {"key": "broadcasts", "label": "Broadcasts", "hint": "WhatsApp & campaign announcements"},
    ],
    "creativeSocial": [
        {"key": "landing", "label": "Landing Pages", "hint": "Landing page draft studio"},
        {"key": "social", "label": "Media Studio", "hint": "Social post & visual drafts"},
        {"key": "calendar", "label": "Posting Calendar", "hint": "Content schedule & queue"},
        {"key": "documents", "label": "Documents", "hint": "Visual A4 quotes, invoices & letters"},
    ],
    "salesOps": [
        {"key": "overview", "label": "Overview", "hint": "Daily sales & ops snapshot"},
        {"key": "inbox", "label": "Inbox", "hint": "WhatsApp & customer conversations"},
        {"key": "pipeline", "label": "Pipeline", "hint": "Sales deals & support tickets"},
        {"key": "contacts", "label": "Contacts", "hint": "Customers, leads & tags"},
        {"key": "bookings", "label": "Booking Calendar", "hint": "Appointments, slots & classes"},
        {"key": "automations", "label": "Automations", "hint": "Follow-ups & triggers"},
        {"key": "approvals", "label": "Approvals", "hint": "Human review queue"},
        {"key": "catalog", "label": "Catalog", "hint": "Offers, services & pricing"},
        {"key": "settings", "label": "Settings", "hint": "Routing, pixels & CRM setup"},
    ],
}

DEFAULT_ENABLED_TABS: dict[str, dict[str, bool]] = {
    "marketing": {
        "overview": True,
        "foundations": True,
        "briefs": True,
        "campaigns": True,
        "links": True,
        "forms": True,
        "chatbots": True,
        "broadcasts": True,
    },
    "creativeSocial": {
        "landing": True,
        "social": True,
        "calendar": True,
        "documents": True,
    },
    "salesOps": {
        "overview": True,
        "inbox": True,
        "pipeline": True,
        "contacts": True,
        "bookings": True,
        "automations": True,
        "approvals": True,
        "catalog": True,
        "settings": True,
    },
}

WORKSPACE_MODULE_PRESETS: dict[str, dict[str, Any]] = {
    "strategy_content": {
        "label": "Strategy & Content",
        "description": "Focus on Strategy, Campaigns, Landing Pages & Social",
        "enabledModules": {
            "marketing": True,
            "creativeSocial": True,
            "salesOps": False,
            "backOffice": False,
            "lounge": False,
        },
        "enabledTabs": {
            "marketing": {
                "overview": True,
                "foundations": True,
                "briefs": False,
                "campaigns": True,
                "links": False,
                "forms": False,
                "chatbots": False,
                "broadcasts": False,
            },
            "creativeSocial": {
                "landing": True,
                "social": True,
                "calendar": True,
                "documents": True,
            },
            "salesOps": deepcopy(DEFAULT_ENABLED_TABS["salesOps"]),
        },
    },
    "all": {
        "label": "Show All",
        "description": "Show every live module and tab",
        "enabledModules": deepcopy(DEFAULT_ENABLED_MODULES),
        "enabledTabs": deepcopy(DEFAULT_ENABLED_TABS),
    },
}


def normalize_enabled_modules(raw: dict[str, Any] | None = None) -> dict[str, bool]:
    src = raw or {}
    return {key: bool(src.get(key, default)) for key, default in DEFAULT_ENABLED_MODULES.items()}


def normalize_enabled_tabs(raw: dict[str, Any] | None = None) -> dict[str, dict[str, bool]]:
    src = raw or {}
    out: dict[str, dict[str, bool]] = {}
    for mod, defaults in DEFAULT_ENABLED_TABS.items():
        mod_raw = src.get(mod) if isinstance(src.get(mod), dict) else {}
        out[mod] = {k: bool(mod_raw.get(k, v)) for k, v in defaults.items()}
    return out


def is_valid_module_tab_key(module_key: str, tab_key: str) -> bool:
    return any(t["key"] == tab_key for t in WORKSPACE_MODULE_CATALOG.get(module_key, []))


def is_tab_enabled(enabled_tabs: dict[str, Any] | None, module_key: str, tab_key: str) -> bool:
    norm = normalize_enabled_tabs(enabled_tabs)
    return norm.get(module_key, {}).get(tab_key, True) is not False


def count_enabled_tabs(enabled_tabs: dict[str, Any] | None, module_key: str) -> tuple[int, int]:
    catalog = WORKSPACE_MODULE_CATALOG.get(module_key, [])
    enabled = sum(1 for t in catalog if is_tab_enabled(enabled_tabs, module_key, t["key"]))
    return enabled, len(catalog)


def is_module_effectively_visible(
    enabled_modules: dict[str, Any] | None,
    enabled_tabs: dict[str, Any] | None,
    module_key: str,
) -> bool:
    if module_key == "lounge" and not SHOW_LOUNGE_MODULE:
        return False
    norm_mod = normalize_enabled_modules(enabled_modules)
    if norm_mod.get(module_key) is False:
        return False
    if module_key in WORKSPACE_MODULE_CATALOG:
        enabled, _ = count_enabled_tabs(enabled_tabs, module_key)
        return enabled > 0
    return True


def apply_tab_toggle(
    current_modules: dict[str, bool],
    current_tabs: dict[str, dict[str, bool]],
    module_key: str,
    tab_key: str,
    enabled: bool,
) -> tuple[dict[str, bool], dict[str, dict[str, bool]]]:
    next_modules = normalize_enabled_modules(current_modules)
    next_tabs = normalize_enabled_tabs(current_tabs)
    next_tabs[module_key][tab_key] = bool(enabled)
    remaining_on, _ = count_enabled_tabs(next_tabs, module_key)
    if remaining_on == 0:
        next_modules[module_key] = False
    elif enabled and not next_modules[module_key]:
        next_modules[module_key] = True
    return next_modules, next_tabs


def is_preset_active(
    enabled_modules: dict[str, Any] | None,
    enabled_tabs: dict[str, Any] | None,
    preset_key: str,
) -> bool:
    preset = WORKSPACE_MODULE_PRESETS.get(preset_key)
    if not preset:
        return False
    norm_mod = normalize_enabled_modules(enabled_modules)
    norm_tabs = normalize_enabled_tabs(enabled_tabs)
    for key, expected in preset["enabledModules"].items():
        if key == "lounge" and not SHOW_LOUNGE_MODULE:
            continue
        if norm_mod.get(key) != expected:
            return False
    if preset_key == "strategy_content":
        for mod in ("marketing", "creativeSocial"):
            for t in WORKSPACE_MODULE_CATALOG[mod]:
                k = t["key"]
                if norm_tabs[mod][k] != preset["enabledTabs"][mod][k]:
                    return False
        return True
    return all(
        is_tab_enabled(norm_tabs, mod, t["key"])
        for mod in ("marketing", "creativeSocial", "salesOps")
        for t in WORKSPACE_MODULE_CATALOG[mod]
    )
