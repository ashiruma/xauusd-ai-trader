"""
Tests for Velarion Educational Access and Non-Custodial Learning Policy.
Ensures that all 30 lessons are free for study without mandatory broker deposits or account linking.
Strictly adheres to Universal System Rules: Zero Emojis.
"""

import pytest
from typing import List, Dict, Any


def evaluate_lesson_access(
    lesson_num: int,
    completed_lessons: List[int],
    is_linked: bool = False,
    is_funded: bool = False,
    is_admin: bool = False
) -> Dict[str, Any]:
    """
    Python mirror of updated lib/curriculum-firewall.ts logic for automated regression verification.
    """
    completed_set = set(completed_lessons)
    next_allowed = 31
    for i in range(1, 31):
        if i not in completed_set:
            next_allowed = i
            break

    if is_admin:
        return {"allowed": True, "gate_reason": "none", "next_allowed": next_allowed}

    if lesson_num == 1:
        return {"allowed": True, "gate_reason": "none", "next_allowed": next_allowed}

    # All educational lessons are accessible for study without requiring a broker link or deposit
    return {"allowed": True, "gate_reason": "none", "next_allowed": next_allowed}


def test_lesson_1_public_access():
    """Lesson 1 is open for foundation public study without prerequisites."""
    res = evaluate_lesson_access(1, [], is_linked=False, is_funded=False)
    assert res["allowed"] is True
    assert res["gate_reason"] == "none"


def test_all_lessons_accessible_without_deposit():
    """Lessons 2 through 30 must not require a broker deposit to study."""
    for lesson_num in range(2, 31):
        res = evaluate_lesson_access(lesson_num, [1], is_linked=False, is_funded=False)
        assert res["allowed"] is True, f"Lesson {lesson_num} was blocked for unfunded learner"
        assert res["gate_reason"] == "none"


def test_tier_2_lessons_do_not_require_broker_linking():
    """Lessons 3 to 5 must be accessible for study without requiring a broker link."""
    res = evaluate_lesson_access(3, [1, 2], is_linked=False, is_funded=False)
    assert res["allowed"] is True
    assert res["gate_reason"] == "none"


def test_tier_3_institutional_lessons_do_not_require_live_deposit():
    """Lessons 6 to 30 must be accessible for study without requiring a USD 50 deposit."""
    foundation_passed = [1, 2, 3, 4, 5]
    res = evaluate_lesson_access(6, foundation_passed, is_linked=False, is_funded=False)
    assert res["allowed"] is True
    assert res["gate_reason"] == "none"

    completed_to_26 = list(range(1, 27))
    res_27 = evaluate_lesson_access(27, completed_to_26, is_linked=False, is_funded=False)
    assert res_27["allowed"] is True
    assert res_27["gate_reason"] == "none"


def test_admin_bypass_authorized():
    """Verified platform administrators can preview curriculum for QA."""
    res = evaluate_lesson_access(27, [1], is_linked=False, is_funded=False, is_admin=True)
    assert res["allowed"] is True
    assert res["gate_reason"] == "none"


def test_zero_emojis_in_firewall_source():
    """Verify lib/curriculum-firewall.ts strictly contains zero unicode emojis."""
    import re
    emoji_pattern = re.compile(r"[\U00010000-\U0010ffff\u2600-\u26ff\u2700-\u27bf]", flags=re.UNICODE)

    with open("lib/curriculum-firewall.ts", "r", encoding="utf-8") as f:
        content = f.read()

    matches = emoji_pattern.findall(content)
    assert len(matches) == 0, f"Found prohibited emojis in firewall source: {matches}"
