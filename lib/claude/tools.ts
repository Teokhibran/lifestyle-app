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

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const PLANNING_TOOLS: Record<"start_week" | "wrap" | "blueprint", Tool> = {
  start_week: {
    name: "save_plan",
    description:
      "Save the week plan (one phone screen). The app fills in the week, the grocery total and the budget. Call it once the plan is ready; calling again replaces it.",
    input_schema: {
      type: "object",
      required: ["training", "cooking", "groceries"],
      properties: {
        stock_check: {
          type: ["array", "null"],
          description: "What was left from last week's shopping, from the marks they gave.",
          items: {
            type: "object",
            required: ["item", "state"],
            properties: {
              item: { type: "string" },
              bought: { ...str, description: "Amount bought, if known." },
              state: { enum: ["gone", "some", "untouched"] },
              left_text: { ...str, description: "Roughly how much is left, e.g. \"half\"." },
            },
          },
        },
        training: {
          type: "array",
          description: "Sessions by day from the schedule; rest days can be left out.",
          items: {
            type: "object",
            required: ["day", "session"],
            properties: {
              day: { enum: DAYS },
              session: { type: "string" },
              exercises: {
                type: "array",
                items: { type: "object", required: ["name"], properties: { name: { type: "string" }, target: { ...str, description: "From Current numbers, e.g. \"99 x 6-8\"." } } },
              },
            },
          },
        },
        cooking: {
          type: "array",
          description: "2-3 batch recipes that use leftovers first.",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string" },
              portions: { type: ["integer", "null"] },
              kcal_per: num,
              protein_per: num,
              cook_day: { enum: DAYS },
              uses_leftovers: { ...str, description: "Which leftovers it uses up." },
              ingredients: { type: "array", items: { type: "string" }, description: "Short list with grams." },
            },
          },
        },
        groceries: {
          type: "array",
          description: "Only what's missing.",
          items: {
            type: "object",
            required: ["item"],
            properties: {
              item: { type: "string" },
              amount: str,
              est_price: { ...num, description: "From known prices; a rough estimate if unknown." },
              store: str,
            },
          },
        },
        notes_md: { ...str, description: "Busy days, meals out, anything else for the week, short." },
      },
    },
  },
  wrap: {
    name: "save_week_summary",
    description:
      "Save the wrap text. The numbers (averages, spend, weight, sessions) are already computed by the app and saved with it; Current numbers are refreshed by the app too.",
    input_schema: {
      type: "object",
      required: ["summary_md", "change_next_week_md"],
      properties: {
        summary_md: { type: "string", description: "The at most 6 lines you show, as markdown." },
        change_next_week_md: { type: "string", description: "The one change for next week." },
        leftovers_md: { ...str, description: "Cooked food left over, if known." },
      },
    },
  },
  blueprint: {
    name: "propose_settings",
    description:
      "Propose updated targets, program and notes. Nothing changes until they tap Approve. Send the full program (every exercise to keep), only the settings that change, and only the note sections that change (keep their keys).",
    input_schema: {
      type: "object",
      required: ["settings_patch", "exercises", "summary_md"],
      properties: {
        settings_patch: {
          type: "object",
          description:
            "Only changed fields: kcal, protein_g, carbs_g, fat_g, fiber_g, sodium_mg_max, sat_fat_g_max, goal_weight_kg, start_weight_kg, weekly_budget, sessions_per_week, schedule {sun..sat: push|pull|legs|upper|lower|cardio|other|rest}, cook_days [sun..sat], timezone, currency.",
        },
        exercises: {
          type: "array",
          description: "The full program after the change, in order per session.",
          items: {
            type: "object",
            required: ["session_type", "name"],
            properties: {
              session_type: { enum: ["push", "pull", "legs", "upper", "lower", "cardio", "other"] },
              name: { type: "string" },
              sets: { type: ["integer", "null"] },
              rep_min: { type: ["integer", "null"] },
              rep_max: { type: ["integer", "null"] },
              rep_note: str,
              substitutions: { type: "array", items: { type: "string" } },
              notes: str,
            },
          },
        },
        blueprint_sections: {
          type: "array",
          items: {
            type: "object",
            required: ["key", "body_md"],
            properties: { key: { type: "string" }, title: { type: "string" }, body_md: { type: "string" } },
          },
        },
        summary_md: { type: "string", description: "One phone screen: what changes and why." },
      },
    },
  },
};

export type ChatMode = "log" | "start_week" | "wrap" | "blueprint";

const BY_NAME = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

/** Tools for a mode: logging uses the logging tools; planning modes get their own tool plus questions and history. */
export function toolsFor(mode: ChatMode): Tool[] {
  if (mode === "log") return TOOLS;
  return [PLANNING_TOOLS[mode], BY_NAME.get_history, BY_NAME.ask_user];
}

// ---------------------------------------------------------------------------
// Recipes (docs/04 v2): one tool per call, forced.
// ---------------------------------------------------------------------------
const recipeDraft = {
  type: "object",
  properties: {
    title: { type: "string" },
    servings: { type: "number", description: "Portions the recipe makes." },
    prep_min: { type: ["integer", "null"] },
    cook_min: { type: ["integer", "null"] },
    tags: { type: "array", items: { type: "string" }, description: "From: breakfast, lunch, dinner, snack, batch, high-protein, cheap, quick, no-cook, one-pan." },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Plain ingredient name, lower case (\"chicken breast\")." },
          grams: { type: ["number", "null"], description: "Grams for the whole recipe; estimate when not stated." },
          qty_text: { type: "string", description: "Amount as written in the source (\"1.75 lb\", \"2 cups\")." },
          approx: { type: "boolean", description: "true when grams are your estimate." },
        },
        required: ["name", "grams", "qty_text", "approx"],
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: { n: { type: "integer" }, text: { type: "string", description: "One short step: pan, heat, order, time, how to tell it's done." }, timer_sec: { type: ["integer", "null"] } },
        required: ["n", "text", "timer_sec"],
      },
    },
    notes: { type: "string", description: "Anything you assumed or changed, one line. Empty if nothing." },
  },
  required: ["title", "servings", "ingredients", "steps", "tags"],
} as const;

export const RECIPE_TOOLS: Record<"save_recipe_draft" | "ingredient_nutrition" | "recipe_ideas", Tool> = {
  save_recipe_draft: {
    name: "save_recipe_draft",
    description: "Save the recipe you read. Only what the source says plus gram estimates; don't invent steps.",
    input_schema: recipeDraft as unknown as Tool["input_schema"],
  },
  ingredient_nutrition: {
    name: "ingredient_nutrition",
    description: "Nutrition per 100 g of each ingredient, raw unless the name says cooked. Null when unknown; never 0 for unknown.",
    input_schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              per_100g: { type: "object", properties: nutrients },
              price_per_100g_usd: { type: ["number", "null"], description: "Typical US grocery price per 100 g." },
            },
            required: ["name", "per_100g"],
          },
        },
      },
      required: ["items"],
    },
  },
  recipe_ideas: {
    name: "recipe_ideas",
    description: "Three new recipe drafts that fit the request, the person's rules and their gap, with per-serving estimates.",
    input_schema: {
      type: "object",
      properties: {
        drafts: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: { ...recipeDraft, properties: { ...recipeDraft.properties, per_serving: { type: "object", properties: { ...nutrients, cost: num } } }, required: [...recipeDraft.required, "per_serving"] },
        },
      },
      required: ["drafts"],
    },
  },
};
