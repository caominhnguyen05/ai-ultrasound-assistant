from app.domain.search import search_key, search_term


def test_search_key_ignores_case_and_accents():
    key = search_key("Nguyễn Văn Đức", "BN-01")
    assert "nguyen van duc" in key
    assert "bn-01" in key
    assert search_term("  ĐỨC ") == "duc"


def test_a_term_cannot_match_across_the_name_code_boundary():
    key = search_key("An", "BN1")
    assert search_term("an") in key
    assert search_term("anbn1") not in key
    assert search_term("an bn1") not in key


def test_search_term_keeps_wildcards_as_plain_characters():
    assert search_term("a_b%") == "a_b%"


def test_blank_term_is_empty():
    assert search_term("   ") == ""
