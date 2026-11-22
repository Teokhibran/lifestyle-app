// Tool JSON schemas for Claude (docs/04). Handlers live in lib/claude/handlers.ts.
import type Anthropic from "@anthropic-ai/sdk";
import { NUTRIENT_KEYS } from "@/lib/entries";

type Tool = Anthropic.Beta.BetaTool;

const num = { type: ["number", "null"] } as const;
const str = { type: ["string", "null"] } as const;
const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, num]));

const rowProps = {
  meal: { enum: ["breakfast", "lunch", "dinner", "snack"] },
  item: { type: "string", description: "Short food name, no portion (\"Eggs\", \"Whole wheat toast\")." },
  qty: { ...num, description: "Amount in `unit`." },
  unit: { ...str, description: "g, ml, pc, slice, scoop, serving, cup, tbsp..." },
  source: { enum: ["home", "out"], description: "home = from groceries at home; out = bought ready to eat." },
  cost: { ...num, description: "home: their share of grocery cost from known prices; out: what they paid incl. tax and tip." },
  currency: { type: "string", description: "3-letter code, default the base currency." },
  approx: { type: "boolean", description: "true when the portion or the nutrients are a guess." },
  food_slug: { ...str, description: "Slug of the saved food used, if any." },
  ...nutrients,
  notes: str,
};

export const TOOLS: Tool[] = [
  {
    name: "log_food",
    description:
      "Save one or more food rows for a day. Numbers are for the whole portion eaten. Unknown numbers are null, never 0. Returns the new row ids, the day's totals and the week's food spend.",
    input_schema: {
      type: "object",
      required: ["date", "rows"],
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        rows: {
          type: "array",
          items: { type: "object", required: ["meal", "item"], properties: rowProps },
        },
      },
    },
  },
  {
    name: "update_entry",
    description:
      "Change an existing row (a correction like \"that was 3 eggs\"). Send only the fields that change; when the portion changes, send the new nutrients and cost too. Returns the day's totals.",
    input_schema: {
      type: "object",
      required: ["entry_id", "patch"],
      properties: {
        entry_id: { type: "string", description: "Row id from Today so far." },
        patch: {
          type: "object",
          properties: { ...rowProps, date: { type: "string", description: "YYYY-MM-DD, to move the row" } },
        },
      },
    },
  },
  {
    name: "delete_entry",
    description: "Delete a row. Returns the day's totals.",
    input_schema: {
      type: "object",
      required: ["entry_id"],
      properties: { entry_id: { type: "string" } },
    },
  },
  {
    name: "log_weight",
    description: "Save a weigh-in in kg (convert lb: kg = lb x 0.4536). Returns this and last week's averages.",
    input_schema: {
      type: "object",
      required: ["date", "kg", "as_typed"],
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        kg: { type: "number" },
        as_typed: { type: "string", description: "What they typed, e.g. \"164 lb\"." },
      },
    },
  },
  {
    name: "log_grocery",
    description:
      "Save a grocery receipt total (shared with the household). No nutrients. For a trip that is for the coming week, set for_next_week: the app dates it the coming Sunday and keeps the real date in notes.",
    input_schema: {
      type: "object",
      required: ["date", "total", "store"],
      properties: {
        date: { type: "string", description: "YYYY-MM-DD: the day of the trip (from the receipt when there is one)." },
        total: { type: "number", description: "Total paid, including tax." },
        currency: { type: "string" },
        store: { type: "string" },
        notes: { ...str, description: "Main items, comma-separated, short." },
        for_next_week: { type: "boolean", description: "true when they say the shopping is for next week." },
      },
    },
  },
  {
    name: "save_price_notes",
    description:
      "Add item prices to their Stores and prices notes, only after they said yes to saving them. One short line per item, e.g. \"Aldi (Nov 21): large eggs $1.67 a dozen\".",
    input_schema: {
      type: "object",
      required: ["lines"],
      properties: { lines: { type: "array", items: { type: "string" }, maxItems: 30 } },
    },
  },
  {
    name: "save_food",
    description:
      "Save or update a food in Saved foods, with nutrients and cost per serving, so repeats get the same numbers. Only when the user asks to save or fix a saved food; repeats are saved automatically.",
    input_schema: {
      type: "object",
      required: ["slug", "name", "serving"],
      properties: {
        slug: { type: "string", description: "kebab-case, e.g. whole-wheat-toast" },
        name: { type: "string" },
        serving: { type: "string", description: "e.g. \"1 slice (32 g)\", \"100 g\"" },
        aliases: { type: "array", items: { type: "string" } },
        ...nutrients,
        cost: { ...num, description: "Cost per serving." },
        currency: { type: "string" },
        source_default: { enum: ["home", "out"] },
      },
    },
  },
  {
    name: "log_workout",
    description:
      "Save a training session: done with its sets, or skipped/moved with a reason in notes. One entry per set, in order. The app matches names to the program and works out next targets; quote per_exercise from the result, never invent progression.",
    input_schema: {
      type: "object",
      required: ["date", "session_type", "status", "sets"],
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        session_type: { enum: ["push", "pull", "legs", "upper", "lower", "cardio", "other"] },
        status: { enum: ["done", "skipped", "moved"] },
        duration_min: num,
        notes: { ...str, description: "Reason for a skip or move, or anything worth keeping." },
        raw_text: { ...str, description: "What they typed, or the text you read from a screenshot." },
        sets: {
          type: "array",
          items: {
            type: "object",
            required: ["exercise_name", "weight", "reps"],
            properties: {
              exercise_name: { type: "string", description: "As logged, e.g. \"Bench press\", \"Shoulder press machine\"." },
              set_no: { type: "integer" },
              weight: { ...num, description: "As logged. Assisted machines: the assist. Dumbbells: Hevy total for both hands, except one-arm rows." },
              unit: { enum: ["lb", "kg"] },
              reps: { type: ["integer", "null"] },
              is_warmup: { type: "boolean" },
            },
          },
        },
      },
    },
  },
  {
    name: "get_history",
    description:
      "Look up older data the prompt doesn't have, e.g. \"what did I eat last Tuesday\". Compact results, max 14 days.",
    input_schema: {
      type: "object",
      required: ["kind", "from", "to"],
      properties: {
        kind: { enum: ["entries", "weights", "workouts"] },
        from: { type: "string", description: "YYYY-MM-DD" },
        to: { type: "string", description: "YYYY-MM-DD" },
      },
    },
  },
  {
    name: "ask_user",
    description:
      "Ask one short question and end the turn. Only when a guess could be off by 300 kcal or more. Nothing else is saved after this.",
    input_schema: {
      type: "object",
      required: ["question"],
      properties: { question: { type: "string" } },
    },
  },
];
