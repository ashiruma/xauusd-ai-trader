import json

with open('lib/curriculum-data.json', 'r', encoding='utf-8') as f:
    d = json.load(f)

for l in d['lessons']:
    if l['globalNum'] in [5, 13, 15, 24, 25, 26, 27, 33, 36]:
        print(f"=== Lesson {l['globalNum']}: {l['title']} ===")
        print("Summary:", l.get("summary"))
        print("Objectives:", l.get("objectives"))
