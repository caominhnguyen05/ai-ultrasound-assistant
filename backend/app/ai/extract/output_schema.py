from app.domain.fields import Registry


def build_output_schema(registry: Registry) -> dict:
    props = {
        "field": {"type": "string", "enum": registry.keys()},
        "value": {"type": ["number", "null"]},
        "unit": {"type": ["string", "null"]},
        "options": {"type": "array", "items": {"type": "string", "enum": registry.option_codes()}},
        "text": {"type": ["string", "null"]},
        "not_assessed": {"type": "boolean"},
        "quote": {"type": "string"},
        "utterance_id": {"type": "string"},
    }
    return {
        "type": "object",
        "properties": {
            "candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": props,
                    "required": list(props),
                    "additionalProperties": False,
                },
            }
        },
        "required": ["candidates"],
        "additionalProperties": False,
    }
