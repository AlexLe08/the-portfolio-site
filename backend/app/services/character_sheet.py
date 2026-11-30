"""The home page's character sheet config: one JSON document in one row.

The document's shape is owned by the character sheet package's zod schema
(@solution-nine/wol-character-panel, its own repository), which publishes
it as a JSON Schema. `npm run generate:character-schema` (from frontend/)
copies the installed package's schema next to this file, and the
frontend's lib/character-schema.test.ts fails if the two copies differ.
So the backend enforces the same structure without a second, hand-written
copy of the rules.

Every object in the schema is closed (additionalProperties: false), so a
save with a key the schema doesn't name (a typo like "subtitel") is refused
here, with the key in the issue's path. zod still strips unknown keys when
the frontend reads the document, so a stray key that got stored before
this check costs nothing on the page.

What JSON Schema can't express stays on the frontend: zod's trimming, and
checks across fields (duplicate ids, a defaultJobId naming a real job).
The frontend reads the document leniently and falls back to its bundled
config, so a document that passes here but not there costs a job, not the
page.
"""

import json
import re
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError
from pydantic import JsonValue
from sqlalchemy.orm import Session

from app import models

SCHEMA_PATH = Path(__file__).with_name("character_sheet.schema.json")

# The bundled config is about 8 KB. This leaves room for every job to grow
# long page sections while keeping one save from storing megabytes.
MAX_CONFIG_BYTES = 256 * 1024

# A document with hundreds of problems is the wrong document, not one to fix
# line by line; past this many, the rest are left out.
MAX_REPORTED_ERRORS = 50

# The table holds one row (see models.CharacterSheet).
ROW_ID = 1

# No format_checker: "format" (e.g. "uri") is only an annotation in JSON
# Schema 2020-12, and checking "uri" would need an extra package. Rules that
# matter are written as patterns in the package's zod schema, which are
# always enforced.
_validator = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))

# The schema's patterns in words, since the raw regex means nothing to the
# person editing the config. Keyed by the exact pattern string; a test fails
# when a package upgrade brings a pattern that isn't here.
PATTERN_HINTS = {
    r"^[a-z0-9][a-z0-9\-]*$": (
        "use lowercase letters, digits and hyphens, starting with a letter or digit"
    ),
    r"^\/(?![/\\])": 'must be a path on this site, starting with a single "/"',
    r"^https?:\/\/": 'must start with "http://" or "https://"',
    r"^(?!(?:job|tab|page)$)[a-z][a-z0-9_\-]*$": (
        "use lowercase letters, digits, underscores and hyphens, starting with a letter;"
        ' "job", "tab" and "page" are taken by the panel'
    ),
}


@dataclass(frozen=True)
class ConfigIssue:
    """One problem, at a path into the document (keys and list indexes)."""

    path: list[str | int]
    message: str
    kind: str  # the JSON Schema keyword that failed, e.g. "minLength"


class ConfigTooLarge(Exception):
    pass


class InvalidConfig(Exception):
    def __init__(self, issues: list[ConfigIssue]):
        super().__init__(f"{len(issues)} problem(s) in the character sheet config")
        self.issues = issues


def find_issues(config: dict[str, JsonValue]) -> list[ConfigIssue]:
    # In path order, so problems read top to bottom; list indexes compare
    # as numbers (jobs.2 before jobs.10), keys alphabetically. Sorted before
    # _explain expands them, so an object's unknown keys come first, in
    # document order, ahead of errors on its other keys.
    errors = sorted(
        _validator.iter_errors(config),
        key=lambda e: [(0, p, "") if isinstance(p, int) else (1, 0, p) for p in e.absolute_path],
    )
    issues = [issue for error in errors for issue in _explain(error)]
    return issues[:MAX_REPORTED_ERRORS]


def _explain(error: ValidationError) -> list[ConfigIssue]:
    """The error itself, or the errors that matter for a union or an extra key.

    Slot actions are a oneOf with one branch per "kind" (zod's
    discriminatedUnion). jsonschema reports only "is not valid under any of
    the given schemas", and its best_match() can pick the wrong branch: for
    {"kind": "link", "href": "//x"} it blames the anchor branch's missing
    "target". The branch whose "kind" matched is the one with no const
    error, so report that branch's errors instead.

    Tooltip items are an anyOf (zod's union): a string or a label/value
    pair. The branch to report is the one whose type matched the item, the
    one with no "type" error on the item itself. When the item's type
    matches no branch, the issue lists the types that would fit.

    jsonschema reports every unknown key in an object as one error on the
    object; each key becomes its own issue, at its own path.

    A union member with no discriminator at all ({"href": "/"} with no
    "kind") matches no branch either; the issue names the missing key and
    the values it can take.
    """
    if error.validator == "additionalProperties":
        return [
            ConfigIssue(
                path=[*error.absolute_path, key],
                message="not in the schema (a typo?)",
                kind="additionalProperties",
            )
            for key in _extra_keys(error.instance, error.schema)
        ] or [_issue(error)]

    if error.validator == "anyOf" and error.context:
        branch = _only_branch(error, lambda sub: sub.validator == "type" and not sub.path)
        if branch is not None:
            return [issue for sub in branch for issue in _explain(sub)]
        # The item's type matched no branch: say which types would.
        wrong_type = [sub for sub in error.context if sub.validator == "type" and not sub.path]
        if len(wrong_type) == len(error.validator_value):
            allowed = " or ".join(_describe_type(sub.schema) for sub in wrong_type)
            return [_issue(error, f"must be {allowed}", kind="type")]
        return [_issue(error)]

    if error.validator != "oneOf" or not error.context:
        return [_issue(error)]

    branch = _only_branch(error, lambda sub: sub.validator == "const")
    if branch is not None:
        return [issue for sub in branch for issue in _explain(sub)]

    # No branch matched its discriminator: list what it could have been.
    consts = [sub for sub in error.context if sub.validator == "const"]
    if consts:
        allowed = ", ".join(json.dumps(sub.validator_value) for sub in consts)
        return [_issue(consts[0], f"must be one of {allowed}")]

    # No discriminator at all: every branch is missing the same key.
    missing = _missing_discriminator(error)
    if missing is not None:
        key, values = missing
        allowed = ", ".join(json.dumps(value) for value in values)
        return [_issue(error, f"needs a {json.dumps(key)}: one of {allowed}", kind="required")]
    return [_issue(error)]


def _only_branch(
    error: ValidationError, rules_out: Callable[[ValidationError], bool]
) -> list[ValidationError] | None:
    """The errors of the one failed branch none of whose errors rule it out."""
    branches: dict[int, list[ValidationError]] = defaultdict(list)
    for sub in error.context:
        branches[sub.schema_path[0]].append(sub)
    matched = [subs for subs in branches.values() if not any(rules_out(s) for s in subs)]
    return matched[0] if len(matched) == 1 else None


def _missing_discriminator(error: ValidationError) -> tuple[str, list[JsonValue]] | None:
    """The key every branch requires, has a const for and lacks, with its consts.

    For a block with no "type", each branch of the oneOf reports
    "'type' is a required property" on the block itself. A key missing from
    only some branches isn't the discriminator.
    """
    branches: dict[int, dict[str, JsonValue]] = {}
    for sub in error.context:
        if sub.validator != "required" or sub.path:
            continue
        for key in sub.validator_value:
            const = sub.schema.get("properties", {}).get(key, {}).get("const")
            if key not in sub.instance and const is not None:
                branches.setdefault(sub.schema_path[0], {})[key] = const
    if len(branches) != len(error.validator_value):
        return None
    shared = set.intersection(*(set(consts) for consts in branches.values()))
    if len(shared) != 1:
        return None
    [key] = shared
    return key, [branches[index][key] for index in sorted(branches)]


_TYPE_NAMES = {
    "string": "a string",
    "number": "a number",
    "integer": "a whole number",
    "boolean": "true or false",
    "array": "a list",
    "object": "an object",
    "null": "null",
}


def _describe_type(schema: dict) -> str:
    """A branch's type in words: 'a string', 'an object with "label" and "value"'."""
    kind = schema.get("type")
    name = _TYPE_NAMES.get(kind) if isinstance(kind, str) else None
    name = name or f"of type {json.dumps(kind)}"
    required = schema.get("required", [])
    if kind == "object" and required:
        keys = " and ".join(json.dumps(key) for key in required)
        return f"{name} with {keys}"
    return name


def _extra_keys(instance: dict[str, JsonValue], schema: dict) -> list[str]:
    """The instance's keys the schema doesn't name, in document order."""
    named = schema.get("properties", {})
    patterns = schema.get("patternProperties", {})
    return [
        key
        for key in instance
        if key not in named and not any(re.search(pattern, key) for pattern in patterns)
    ]


def _issue(
    error: ValidationError, message: str | None = None, kind: str | None = None
) -> ConfigIssue:
    return ConfigIssue(
        path=list(error.absolute_path),
        message=message or _plain_message(error),
        kind=kind or str(error.validator),
    )


def _plain_message(error: ValidationError) -> str:
    """jsonschema's message, minus the echoed value or raw regex where it has one.

    Its maxItems, maxLength and pattern messages start with the whole value
    (a list of objects, a long string) and end with the limit or the regex.
    The issue's path already says where the value is.
    """
    limit = error.validator_value
    if error.validator == "maxItems":
        return f"has {len(error.instance)} items; the limit is {limit}"
    if error.validator == "maxLength":
        return f"is {len(error.instance)} characters; the limit is {limit}"
    if error.validator == "pattern":
        return PATTERN_HINTS.get(limit, "isn't in the format this field expects")
    return error.message


def get_config(db: Session) -> models.CharacterSheet | None:
    return db.get(models.CharacterSheet, ROW_ID)


def save_config(db: Session, config: dict[str, JsonValue]) -> models.CharacterSheet:
    """Validate the whole document, then insert or replace the one row."""
    if len(json.dumps(config, ensure_ascii=False).encode()) > MAX_CONFIG_BYTES:
        raise ConfigTooLarge
    issues = find_issues(config)
    if issues:
        raise InvalidConfig(issues)

    row = get_config(db)
    if row is None:
        row = models.CharacterSheet(id=ROW_ID, config=config)
        db.add(row)
    else:
        row.config = config
    db.commit()
    db.refresh(row)
    return row
