import json

with open("lib/curriculum-data.json", "r", encoding="utf-8") as f:
    d = json.load(f)

lessons = d.get("lessons", [])
print(f"Total lessons: {len(lessons)}")
for l in lessons:
    print(f"{l.get('globalNum')}. [{l.get('stageTitle')}] {l.get('title')}")
