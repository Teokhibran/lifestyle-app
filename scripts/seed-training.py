#!/usr/bin/env python3
"""Load the training program and Current numbers (docs/07, from the Nov 15 blueprint) for one user.

Usage: python3 scripts/seed-training.py [email] | psql "$SUPABASE_DB_URL"
Default user: the first ALLOWED_EMAILS entry. Replaces that user's program and seeded targets
(source 'manual' on 2026-11-15); logged workouts and targets from logs are kept.
"""
import pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
env = dict(l.split("=", 1) for l in (root / ".env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
email = (sys.argv[1] if len(sys.argv) > 1 else env["ALLOWED_EMAILS"].split(",")[0]).strip().lower()

BB = (5, "lb", None)            # barbell: smallest plates
DB = (5, "lb", "next dumbbell")  # dumbbells (Hevy totals for both hands, except one-arm row)
MC = (5, "lb", "one plate or pin")
CB = (2.5, "lb", "one plate or pin")
DB_NOTE = "Hevy dumbbell weights are totals for both hands."

# session, name, sets, rep_min, rep_max, rep_note, substitutions, notes, step, aliases, extra
P = [
    ("push", "Bench press", 3, 6, 8, None, [], None, BB, ["barbell bench press", "bench", "flat bench"], {}),
    ("push", "Seated dumbbell shoulder press", 3, 8, 10, None, ["Shoulder press machine"], DB_NOTE, DB, ["dumbbell shoulder press", "db shoulder press", "shoulder press"], {}),
    ("push", "Incline dumbbell press", 3, 8, 12, None, ["Cable chest fly"], DB_NOTE, DB, ["incline db press", "incline bench press (dumbbell)"], {}),
    ("push", "Cable or machine lateral raise", 3, 12, 15, None, ["Lateral raise machine", "Cable lateral raise"], None, CB, ["lateral raise"], {}),
    ("push", "Rope triceps pushdown", 3, 10, 15, None, ["Seated dip machine"], None, CB, ["triceps pushdown", "rope pushdown", "tricep pushdown"], {}),
    ("pull", "Lat pulldown", 3, 8, 12, None, [], None, MC, ["lat pulldown (cable)", "pulldown"], {}),
    ("pull", "Chest-supported row", 3, 8, 12, None, ["T-bar row", "Chest-supported T-bar row", "Machine row"], None, MC, ["chest supported row"], {}),
    ("pull", "Seated cable row", 2, 10, 12, None, [], None, MC, ["seated row", "cable row"], {}),
    ("pull", "Face pull", 3, 12, 15, None, [], None, CB, ["face pulls"], {}),
    ("pull", "EZ-bar curl", 3, 8, 12, None, [], None, BB, ["ez bar curl", "ez curl"], {}),
    ("pull", "Hammer curl", 2, 10, 12, None, [], DB_NOTE, DB, ["hammer curl (dumbbell)", "db hammer curl"], {}),
    ("legs", "Back squat", 3, 6, 8, None, [], None, BB, ["squat", "barbell squat", "squat (barbell)"], {}),
    ("legs", "Romanian deadlift", 3, 8, 10, None, ["Deadlift"], None, BB, ["rdl", "romanian deadlift (barbell)"], {}),
    ("legs", "Leg press", 3, 10, 12, None, [], None, (10, "lb", "one plate"), ["leg press (machine)"], {}),
    ("legs", "Lying leg curl", 3, 10, 12, None, ["Seated leg curl"], None, MC, ["lying leg curl (machine)"], {}),
    ("legs", "Standing calf raise", 3, 12, 15, None, [], None, (10, "lb", "one plate or pin"), ["standing calf raise (machine)"], {}),
    ("upper", "Overhead press (barbell)", 3, 6, 8, None, [], "The bar is 45 lb (20 kg).", BB, ["overhead press", "ohp", "barbell overhead press", "military press"], {}),
    ("upper", "Pull-up", 3, 6, 10, None, ["Assisted pull-up machine"], "Assisted machine: weight = assist, so less is better.", (10, "lb", "one pin less assist"), ["assisted pull-up", "pull up", "pullup", "assisted pull up"], {"assisted": True}),
    ("upper", "Dumbbell bench press", 3, 8, 12, None, ["Chest press machine"], DB_NOTE, DB, ["db bench press", "bench press (dumbbell)"], {}),
    ("upper", "One-arm dumbbell row", 3, 8, 12, None, [], "One dumbbell, not a total.", DB, ["one arm dumbbell row", "single arm dumbbell row", "db row", "dumbbell row"], {}),
    ("upper", "Dumbbell or machine lateral raise", 2, 12, 15, None, ["Lateral raise machine"], None, DB, ["dumbbell lateral raise", "db lateral raise"], {}),
    ("upper", "Dumbbell curl", 2, 10, 12, None, [], "Straight sets, no supersets.", DB, ["db curl", "bicep curl (dumbbell)", "biceps curl"], {}),
    ("upper", "Overhead triceps extension", 2, 10, 12, None, [], None, DB, ["overhead tricep extension", "triceps extension"], {}),
    ("lower", "Hack squat", 3, 8, 12, None, ["Smith machine squat"], None, (10, "lb", "one plate"), ["hack squat (machine)"], {}),
    ("lower", "Hip thrust", 3, 8, 12, None, [], None, BB, ["barbell hip thrust", "hip thrust (barbell)"], {}),
    ("lower", "Bulgarian split squat", 2, 8, 10, "each leg", [], DB_NOTE, DB, ["split squat", "bulgarian split squat (dumbbell)"], {}),
    ("lower", "Leg extension", 3, 12, 15, None, [], None, MC, ["leg extension (machine)"], {}),
    ("lower", "Seated leg curl", 3, 10, 12, None, [], None, MC, ["seated leg curl (machine)"], {}),
    ("lower", "Calf raise", 3, 12, 15, None, [], None, (10, "lb", "one plate or pin"), ["seated calf raise", "calf raises"], {}),
    ("other", "Cable crunch", 3, 10, 15, None, ["Hanging knee raise"], "Optional after Wed or Sat.", CB, [], {"active": False}),
]

# slot name, exercise_name as done, best weight, best reps, next weight, next text
T = [
    ("Bench press", "Bench press", 94, 8, 94, "8-8-8 at 94, then 99"),
    ("Seated dumbbell shoulder press", "Shoulder press machine", 50.7, 12, None, "go up one step"),
    ("Incline dumbbell press", "Cable chest fly", 30, 10, 30, "or incline DB 60 x 8"),
    ("Cable or machine lateral raise", "Lateral raise machine", 35, 13, 40, "40 x 12"),
    ("Rope triceps pushdown", "Seated dip machine", 91, 15, 100, "100 x 10-15"),
    ("Rope triceps pushdown", "Rope triceps pushdown", 27.5, 15, None, None),
    ("Lat pulldown", "Lat pulldown", 90, 10, 90, None),
    ("Chest-supported row", "T-bar row", 60, 12, 65, "65 x 8-12"),
    ("Seated cable row", "Seated cable row", 70, 12, 75, "75 x 10-12"),
    ("Face pull", "Face pull", 47.5, 10, 47.5, None),
    ("EZ-bar curl", "EZ-bar curl", 30, 15, 35, "35 x 8-12"),
    ("Hammer curl", "Hammer curl", 30, 12, 35, "35 x 10-12"),
    ("Back squat", "Back squat", 84, 6, 85, "85-95"),
    ("Romanian deadlift", "Deadlift", 84, 8, 85, "RDL ~85 x 8-10"),
    ("Leg extension", "Leg extension", 55, 12, 55, None),
    ("Seated leg curl", "Seated leg curl", 60, 10, 60, None),
    ("Standing calf raise", "Standing calf raise", 90, 12, 90, None),
    ("Overhead press (barbell)", "Overhead press (barbell)", 55, 6, 55, "55 x 6-8, then 60"),
    ("Pull-up", "Assisted pull-up machine", 120, 6, 110, "110 assist"),
    ("Dumbbell bench press", "Chest press machine", 70, 10, 70, "70 x 12"),
    ("One-arm dumbbell row", "One-arm dumbbell row", 60, 10, 60, "10+ on all sets"),
]


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, list):
        return "array[" + ",".join(q(x) for x in v) + "]::text[]" if v else "'{}'::text[]"
    return "'" + str(v).replace("'", "''") + "'"


print("begin;")
print(f"create temp table u as select id from auth.users where lower(email) = {q(email)};")
print("do $$ begin if (select count(*) from u) <> 1 then raise exception 'user not found'; end if; end $$;")
print("delete from public.exercise_targets where user_id = (select id from u) and source = 'manual' and as_of = '2026-11-15';")
print("delete from public.exercises where user_id = (select id from u) and id not in (select exercise_id from public.workout_sets where exercise_id is not null);")
pos = {}
for s, name, sets, lo, hi, note, subs, notes, step, aliases, extra in P:
    pos[s] = pos.get(s, 0) + 1
    print(
        "insert into public.exercises (user_id, session_type, position, name, aliases, sets, rep_min, rep_max, rep_note, "
        "substitutions, notes, step, step_unit, step_text, per_side, assisted, active) "
        f"select id, {q(s)}, {pos[s]}, {q(name)}, {q(aliases)}, {sets}, {lo}, {hi}, {q(note)}, {q(subs)}, {q(notes)}, "
        f"{step[0]}, {q(step[1])}, {q(step[2])}, {q(note == 'each leg')}, {q(extra.get('assisted', False))}, {q(extra.get('active', True))} "
        f"from u where not exists (select 1 from public.exercises e where e.user_id = u.id and e.name = {q(name)});"
    )
for slot, done, bw, br, nw, nt in T:
    print(
        "insert into public.exercise_targets (user_id, exercise_id, exercise_name, as_of, best_weight, unit, best_reps, next_weight, next_reps_text, source) "
        f"select u.id, e.id, {q(done)}, '2026-11-15', {bw}, 'lb', {br}, {q(nw)}, {q(nt)}, 'manual' "
        f"from u join public.exercises e on e.user_id = u.id and e.name = {q(slot)};"
    )
# Sessions logged in week 2 (blueprint "Last week": Upper Sun Nov 8, Push Wed Nov 11), so Wrap sees 2 of 5.
W = [
    ("2026-11-08", "upper", "Upper, first time (from Hevy, Nov 8).", [
        ("Overhead press (barbell)", "Overhead press (barbell)", [(55, 6), (55, 6)]),
        ("Pull-up", "Assisted pull-up machine", [(120, 5), (120, 6)]),
        ("Dumbbell bench press", "Chest press machine", [(70, 10), (70, 10)]),
        ("One-arm dumbbell row", "One-arm dumbbell row", [(60, 10), (60, 10), (60, 8)]),
        ("Dumbbell or machine lateral raise", "Lateral raise machine", [(40, 10), (40, 10)]),
    ]),
    ("2026-11-11", "push", "Push (from Hevy, Nov 11).", [
        ("Bench press", "Bench press", [(94, 8), (94, 8), (94, 5)]),
        ("Seated dumbbell shoulder press", "Shoulder press machine", [(50.7, 11), (50.7, 12), (50.7, 10)]),
        ("Incline dumbbell press", "Cable chest fly", [(30, 10), (30, 10), (30, 10)]),
        ("Cable or machine lateral raise", "Lateral raise machine", [(35, 13), (35, 13)]),
        ("Rope triceps pushdown", "Seated dip machine", [(91, 15)]),
    ]),
]
print("delete from public.workouts where user_id = (select id from u) and raw_text = 'seed: blueprint Nov 15';")
for date, kind, notes, lifts in W:
    print(
        "with w as (insert into public.workouts (user_id, date, session_type, status, notes, raw_text) "
        f"select id, '{date}', {q(kind)}, 'done', {q(notes)}, 'seed: blueprint Nov 15' from u returning id, user_id) "
        "insert into public.workout_sets (user_id, workout_id, exercise_id, exercise_name, set_no, weight, unit, reps) values "
        + ", ".join(
            f"((select user_id from w), (select id from w), (select e.id from public.exercises e where e.user_id = (select id from u) and e.name = {q(slot)}), {q(done)}, {i + 1}, {wt}, 'lb', {r})"
            for slot, done, sets in lifts
            for i, (wt, r) in enumerate(sets)
        )
        + ";"
    )
print("select session_type, count(*) from public.exercises where user_id = (select id from u) group by 1 order by 1;")
print("select date, session_type, (select count(*) from public.workout_sets s where s.workout_id = w.id) as sets from public.workouts w where user_id = (select id from u) order by date;")
print("select count(*) as targets from public.exercise_targets where user_id = (select id from u);")
print("commit;")
