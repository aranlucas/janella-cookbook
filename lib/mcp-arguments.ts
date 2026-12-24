import { asSchema, type ToolExecuteFunction, type ToolSet } from "ai";
import { z } from "zod";
import type { JsonObject, JsonValue } from "@/types/json";
import { isJsonArray, readJsonObject } from "./json";

const fieldSchema = z.object({
  type: z.union([z.string(), z.array(z.string())]).optional(),
  enum: z.array(z.json()).optional(),
  const: z.json().optional(),
  required: z.array(z.string()).optional(),
  get anyOf() {
    return z.array(fieldSchema).optional();
  },
  get oneOf() {
    return z.array(fieldSchema).optional();
  },
  get properties() {
    return z.record(z.string(), fieldSchema).optional();
  },
  get items() {
    return fieldSchema.optional();
  },
});

type FieldSchema = z.infer<typeof fieldSchema>;

type NamedTool = [string, ToolSet[string]];

function acceptsNull(schema: FieldSchema): boolean {
  if (schema.type !== undefined) {
    return [schema.type].flat().includes("null");
  }

  const variants = schema.anyOf ?? schema.oneOf;

  if (variants !== undefined) {
    return variants.some(acceptsNull);
  }

  // A schema that doesn't restrict its values, or that we can't read, may accept null.
  return schema.enum === undefined && schema.const === undefined
    ? true
    : schema.const === null || (schema.enum?.includes(null) ?? false);
}

/** Drops nulls that the schema rejects from optional fields, at any depth. */
export function omitRejectedNulls(value: JsonValue, schema: FieldSchema): JsonValue {
  const { items, properties = {}, required = [] } = schema;

  if (isJsonArray(value)) {
    return items ? value.map((item) => omitRejectedNulls(item, items)) : [...value];
  }

  const object = readJsonObject(value);

  if (!object) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(object).flatMap(([name, field]) => {
      const property = properties[name];

      if (!property) {
        return [[name, field]];
      }

      return field === null && !required.includes(name) && !acceptsNull(property)
        ? []
        : [[name, omitRejectedNulls(field, property)]];
    }),
  );
}

/**
 * Some models fill optional tool arguments with null. The grocery server rejects those calls, and
 * the model repeats them until it runs out of steps.
 */
export async function tolerateNullArguments(tools: ToolSet): Promise<ToolSet> {
  const entries: NamedTool[] = await Promise.all(
    Object.entries(tools).map(async ([name, tool]): Promise<NamedTool> => {
      const { execute } = tool;
      const schema = fieldSchema.safeParse(await asSchema(tool.inputSchema).jsonSchema);

      if (!execute || !schema.success) {
        return [name, tool];
      }

      const tolerant: ToolExecuteFunction<JsonValue, unknown, JsonObject> = async (
        input,
        options,
      ) => {
        const output: unknown = await execute(omitRejectedNulls(input, schema.data), options);

        return output;
      };

      return [name, { ...tool, execute: tolerant }];
    }),
  );

  return Object.fromEntries(entries);
}
