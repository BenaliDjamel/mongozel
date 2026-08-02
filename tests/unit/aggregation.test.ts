import { describe, expect, it } from "vitest";
import type { PipelineStage } from "~/utils/aggregation";
import {
  createPipelineStageFactory,
  planStagePreviews,
  stageTextForOperator,
} from "~/utils/aggregation";

function buildStage(overrides: Partial<PipelineStage> = {}): PipelineStage {
  return {
    id: 0,
    operator: undefined,
    text: "",
    enabled: true,
    collapsed: false,
    ...overrides,
  };
}

describe("planStagePreviews", () => {
  it("excludes a disabled stage without blocking later stages", () => {
    const plans = planStagePreviews([
      buildStage({ enabled: false, operator: "$match", text: "{ a: 1 }" }),
      buildStage({ operator: "$limit", text: "10" }),
    ]);

    expect(plans[0]).toEqual({ kind: "excluded" });
    expect(plans[1]).toEqual({
      kind: "run",
      requestStages: [{ operator: "$limit", text: "10" }],
    });
  });

  it("excludes a disabled stage even when it is also a draft", () => {
    const plans = planStagePreviews([buildStage({ enabled: false })]);

    expect(plans[0]).toEqual({ kind: "excluded" });
  });

  it("marks a stage without an operator as a draft missing its operator", () => {
    const plans = planStagePreviews([buildStage()]);

    expect(plans[0]).toEqual({ kind: "draft", missing: "operator" });
  });

  it.each(["", "   \n  "])(
    "marks an operator with blank text %j as a draft missing its value",
    (blankText) => {
      const plans = planStagePreviews([
        buildStage({ operator: "$match", text: blankText }),
      ]);

      expect(plans[0]).toEqual({ kind: "draft", missing: "value" });
    },
  );

  it("flags unparseable text as invalid and blocks every later valid stage", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$match", text: "{" }),
      buildStage({ operator: "$limit", text: "10" }),
      buildStage({ operator: "$sort", text: "{ field: -1 }" }),
    ]);

    expect(plans[0]).toEqual({ kind: "invalid" });
    expect(plans[1]).toEqual({
      kind: "blocked",
      blockedBy: { reason: "invalid", stageNumber: 1 },
    });
    expect(plans[2]).toEqual({
      kind: "blocked",
      blockedBy: { reason: "invalid", stageNumber: 1 },
    });
  });

  it("treats an unfilled bare-identifier placeholder as invalid", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$out", text: "collection" }),
    ]);

    expect(plans[0]).toEqual({ kind: "invalid" });
  });

  it("keeps reporting the first invalid stage past a second invalid one", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$match", text: "{" }),
      buildStage({ operator: "$sort", text: "{" }),
      buildStage({ operator: "$limit", text: "10" }),
    ]);

    expect(plans[1]).toEqual({ kind: "invalid" });
    expect(plans[2]).toEqual({
      kind: "blocked",
      blockedBy: { reason: "invalid", stageNumber: 1 },
    });
  });

  it("numbers the blocker by pipeline position, counting excluded and draft stages", () => {
    const plans = planStagePreviews([
      buildStage({ enabled: false }),
      buildStage(),
      buildStage({ operator: "$match", text: "{" }),
      buildStage({ operator: "$limit", text: "10" }),
    ]);

    expect(plans[3]).toEqual({
      kind: "blocked",
      blockedBy: { reason: "invalid", stageNumber: 3 },
    });
  });

  it.each(["$out", "$merge"])(
    "never runs %s and blocks the stages after it",
    (writeOperator) => {
      const plans = planStagePreviews([
        buildStage({ operator: "$match", text: "{ a: 1 }" }),
        buildStage({ operator: writeOperator, text: "'archive'" }),
        buildStage({ operator: "$limit", text: "10" }),
      ]);

      expect(plans[1]).toEqual({ kind: "write-stage" });
      expect(plans[2]).toEqual({
        kind: "blocked",
        blockedBy: { reason: "write-stage", stageNumber: 2 },
      });
    },
  );

  it("keeps the first blocker when a write stage follows an invalid stage", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$match", text: "{" }),
      buildStage({ operator: "$out", text: "'archive'" }),
      buildStage({ operator: "$limit", text: "10" }),
    ]);

    expect(plans[1]).toEqual({ kind: "write-stage" });
    expect(plans[2]).toEqual({
      kind: "blocked",
      blockedBy: { reason: "invalid", stageNumber: 1 },
    });
  });

  it("sends only the enabled valid non-write prefix in a run request", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$match", text: "{ a: 1 }" }),
      buildStage({ enabled: false, operator: "$limit", text: "10" }),
      buildStage(),
      buildStage({ operator: "$skip", text: "   " }),
      buildStage({ operator: "$sort", text: "{ field: -1 }" }),
    ]);

    expect(plans[4]).toEqual({
      kind: "run",
      requestStages: [
        { operator: "$match", text: "{ a: 1 }" },
        { operator: "$sort", text: "{ field: -1 }" },
      ],
    });
  });

  it("grows successive run plans by one stage", () => {
    const plans = planStagePreviews([
      buildStage({ operator: "$match", text: "{ a: 1 }" }),
      buildStage({ operator: "$sort", text: "{ field: -1 }" }),
      buildStage({ operator: "$limit", text: "10" }),
    ]);

    expect(plans).toEqual([
      {
        kind: "run",
        requestStages: [{ operator: "$match", text: "{ a: 1 }" }],
      },
      {
        kind: "run",
        requestStages: [
          { operator: "$match", text: "{ a: 1 }" },
          { operator: "$sort", text: "{ field: -1 }" },
        ],
      },
      {
        kind: "run",
        requestStages: [
          { operator: "$match", text: "{ a: 1 }" },
          { operator: "$sort", text: "{ field: -1 }" },
          { operator: "$limit", text: "10" },
        ],
      },
    ]);
  });
});

describe("stageTextForOperator", () => {
  it("fills blank text with the next operator's template", () => {
    expect(stageTextForOperator("", undefined, "$limit")).toBe("10");
    expect(stageTextForOperator("   \n", "$match", "$skip")).toBe("5");
  });

  it("swaps text still equal to the previous operator's template", () => {
    expect(stageTextForOperator("10", "$limit", "$skip")).toBe("5");
    expect(stageTextForOperator("{\n  \n}", "$match", "$limit")).toBe("10");
  });

  it("keeps user-edited text on an operator switch", () => {
    expect(stageTextForOperator("{ a: 1 }", "$match", "$limit")).toBe(
      "{ a: 1 }",
    );
    expect(stageTextForOperator("{ a: 1 }", undefined, "$limit")).toBe(
      "{ a: 1 }",
    );
  });

  it("clears an untouched stage when the operator is cleared", () => {
    expect(stageTextForOperator("", "$match", undefined)).toBe("");
    expect(stageTextForOperator("10", "$limit", undefined)).toBe("");
  });

  it("keeps edited text when the operator is cleared", () => {
    expect(stageTextForOperator("{ a: 1 }", "$match", undefined)).toBe(
      "{ a: 1 }",
    );
  });

  it("falls back to the current text when the next operator has no template", () => {
    expect(stageTextForOperator("10", "$limit", "$notAStage")).toBe("10");
  });
});

describe("createPipelineStageFactory", () => {
  it("creates blank enabled drafts with ids counting up from 1", () => {
    const createStage = createPipelineStageFactory();

    expect(createStage()).toEqual({
      id: 1,
      operator: undefined,
      text: "",
      enabled: true,
      collapsed: false,
    });
    expect(createStage().id).toBe(2);
    expect(createStage().id).toBe(3);
  });

  it("gives each factory its own id sequence", () => {
    const firstFactory = createPipelineStageFactory();

    firstFactory();
    firstFactory();

    expect(createPipelineStageFactory()().id).toBe(1);
  });
});
