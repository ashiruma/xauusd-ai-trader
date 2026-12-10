"""
Verification tests for the 48-Lesson / 6-Stage Velarion Academy Upgrade:
- Completes all 7 draft placeholders in Stages 01-05 (zero drafts remaining).
- Adds Stage 06 (Lessons 41-48) covering Auction Market Theory, Volume Profile,
  Liquidity Heatmaps, Delta/CVD & Big Trades, Footprint Clusters, Net Gamma
  Exposure (GEX), Unified ICT + Order Flow Confluence, and Futures-to-Gold mapping.
- Validates multi-question quizzes, glossary coverage, and strict zero-emoji compliance.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EMOJI_PATTERN = re.compile(
    r"[\U00010000-\U0010ffff\u2600-\u26ff\u2700-\u27bf]", flags=re.UNICODE
)


def test_curriculum_has_48_complete_lessons_and_zero_drafts():
    data = json.loads((ROOT / "lib" / "curriculum-data.json").read_text(encoding="utf-8"))
    lessons = data["lessons"]
    assert len(lessons) == 48
    assert [l["globalNum"] for l in lessons] == list(range(1, 49))

    for lesson in lessons:
        assert lesson.get("isDraft") is False, f"Lesson {lesson['globalNum']} is still marked as draft"
        assert "[DRAFT PLACEHOLDER" not in lesson.get("content", "")
        assert "[Draft Check]" not in lesson.get("quiz", {}).get("question", "")
        assert len(lesson.get("content", "").split()) >= 100, (
            f"Lesson {lesson['globalNum']} content is too short"
        )
        quiz = lesson["quiz"]
        assert 0 <= quiz["correct"] < len(quiz["options"])


def test_curriculum_summary_projection_matches_48_lessons():
    summary = json.loads((ROOT / "lib" / "curriculum-summary.json").read_text(encoding="utf-8"))
    lessons = summary["lessons"]
    assert len(lessons) == 48
    assert [l["globalNum"] for l in lessons] == list(range(1, 49))
    allowed = {"id", "level", "levelTitle", "lessonNum", "globalNum", "title", "summary"}
    for lesson in lessons:
        assert set(lesson.keys()) == allowed


def test_stage_6_covers_all_required_order_flow_and_gex_pillars():
    data = json.loads((ROOT / "lib" / "curriculum-data.json").read_text(encoding="utf-8"))
    stage_6 = [l for l in data["lessons"] if l["globalNum"] >= 41]
    assert len(stage_6) == 8
    assert all(l.get("stageNum") == 6 for l in stage_6)

    combined = "\n".join(
        f"{l['title']} {l['summary']} {l['content']} {l['example']}" for l in stage_6
    ).lower()
    for required_term in [
        "volume profile",
        "point of control",
        "value area",
        "low volume node",
        "liquidity heatmap",
        "depth of market",
        "cumulative volume delta",
        "big trades",
        "footprint",
        "stacked",
        "net gamma exposure",
        "gex",
        "gamma flip",
        "call wall",
        "put wall",
        "fair value gap",
        "order block",
        "xauusd",
    ]:
        assert required_term in combined, f"Missing core Stage 06 concept: {required_term}"


def test_glossary_includes_order_flow_and_gex_terms():
    data = json.loads((ROOT / "lib" / "curriculum-data.json").read_text(encoding="utf-8"))
    glossary = data["glossary"]
    assert len(glossary) >= 64
    terms = {g["term"].lower() for g in glossary}
    for required in [
        "order flow",
        "volume profile",
        "point of control (poc)",
        "liquidity heatmap",
        "cumulative volume delta (cvd)",
        "footprint chart (bid x ask cluster)",
        "net gamma exposure (gex)",
        "gamma flip (zero gamma)",
    ]:
        assert required in terms, f"Missing glossary term: {required}"


def test_quiz_data_covers_completed_and_stage_6_lessons():
    quiz_src = (ROOT / "lib" / "quizData.ts").read_text(encoding="utf-8")
    for lesson_num in range(1, 49):
        assert re.search(rf"^\s*{lesson_num}:\s*\[", quiz_src, re.MULTILINE), (
            f"Missing 3-question assessment in LESSON_3_QUESTION_QUIZZES for lesson {lesson_num}"
        )
        assert re.search(rf"^\s*{lesson_num}:\s*\{{", quiz_src, re.MULTILINE), (
            f"Missing takeaways entry in LESSON_TAKEAWAYS for lesson {lesson_num}"
        )


def test_curriculum_json_quizzes_are_balanced():
    data = json.loads((ROOT / "lib" / "curriculum-data.json").read_text(encoding="utf-8"))
    lessons = data["lessons"]
    dist = {0: 0, 1: 0, 2: 0, 3: 0}
    longest_correct = 0
    for lesson in lessons:
        quiz = lesson["quiz"]
        ci = quiz["correct"]
        opts = quiz["options"]
        dist[ci] += 1
        if len(opts[ci]) == max(len(o) for o in opts):
            longest_correct += 1
    for idx in range(4):
        share = dist[idx] / len(lessons)
        assert 0.20 <= share <= 0.30, f"Unbalanced curriculum-data.json answer slot {idx}: {dist}"
    assert longest_correct / len(lessons) < 0.50, (
        f"curriculum-data.json longest-is-correct too high: {longest_correct}/{len(lessons)}"
    )


def test_zero_emojis_across_upgraded_education_files():
    files_to_check = [
        "lib/curriculum-data.json",
        "lib/curriculum-summary.json",
        "lib/quizData.ts",
        "lib/site-data.ts",
        "lib/courseProgress.ts",
        "lib/curriculum-levels.ts",
        "lib/curriculum-firewall.ts",
        "lib/assistant-knowledge.ts",
        "lib/partner.ts",
        "lib/server/partner-store.ts",
        "lib/server/tenant-guard.ts",
        "lib/server/school-cookie.ts",
        "components/academy/TradingDiagrams.tsx",
        "components/admin/PartnerRotationManager.tsx",
        "components/providers/PartnerProvider.tsx",
        "components/CourseProgressGate.tsx",
        "components/LessonQuiz.tsx",
        "components/Footer.tsx",
        "app/academy/page.tsx",
        "app/academy/hierarchy/page.tsx",
        "app/academy/syllabus/page.tsx",
        "app/academy/glossary/page.tsx",
        "app/academy/[lessonSlug]/page.tsx",
        "public/llms.txt",
    ]
    for rel in files_to_check:
        text = (ROOT / rel).read_text(encoding="utf-8")
        found = EMOJI_PATTERN.findall(text)
        assert not found, f"Found prohibited emojis in {rel}: {found}"
