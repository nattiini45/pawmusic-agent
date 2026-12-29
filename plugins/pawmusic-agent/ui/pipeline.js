export function derivePipelineStages(state) {
  const run = state?.run;
  const midi = state?.midi;
  const stages = { draft: "pending", judge: "pending", export: "pending", midi: "pending", render: "pending" };
  if (!run) return stages;

  if (run.status === "complete") {
    stages.draft = "complete";
    stages.judge = "complete";
    stages.export = "complete";
  } else if (run.status === "exporting") {
    stages.draft = "complete";
    stages.judge = "complete";
    stages.export = "active";
  } else if (["judging", "summarizing"].includes(run.status)) {
    stages.draft = "complete";
    stages.judge = "active";
  } else {
    stages.draft = "active";
  }

  if (run.status === "complete" && midi) {
    if (midi.status === "complete") {
      stages.midi = "complete";
      stages.render = midi.renderPath || state?.audio?.reconstruction ? "complete" : "pending";
    } else if (midi.status === "rendering") {
      stages.midi = "complete";
      stages.render = "active";
    } else if (midi.status === "judging") {
      stages.midi = "active";
      stages.render = midi.renderPath || state?.audio?.reconstruction ? "complete" : "pending";
    } else if (["analyzing", "planning", "between-rounds"].includes(midi.status)) {
      stages.midi = "active";
    }
  }

  let activeAssigned = false;
  for (const stage of ["draft", "judge", "export", "midi", "render"]) {
    if (stages[stage] !== "active") continue;
    if (activeAssigned) stages[stage] = "pending";
    else activeAssigned = true;
  }
  return stages;
}
