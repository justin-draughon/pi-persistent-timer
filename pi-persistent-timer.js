// SPDX-License-Identifier: MIT
// This file also works as a standalone Pi extension.
export default function persistentTimer(pi) {
  const timer = timed(pi);
  let busy = false;
  pi.registerCommand("persistent", {
    description: "Keep improving a task in this session. Try /persistent 30m <task>",
    async handler(input, ctx) {
      const args = input.trim();
      if (args === "help")
        return ctx.ui.notify(
          "/persistent [30m|1h|until-stop] [task]\n/persistent status · /persistent stop · Esc to cancel\nWorks in this project with the current model and permissions.",
          "info",
        );
      if (ctx.mode !== "tui" || !ctx.hasUI)
        return ctx.ui.notify("Use /persistent in an interactive Pi session.", "warning");
      if (["stop", "pause", "off"].includes(args)) return timer.stop(ctx);
      if (args === "status") return ctx.ui.notify(timer.status(), "info");
      if (busy || timer.active() || !ctx.isIdle())
        return ctx.ui.notify("Pi is already working. Press Esc to stop.", "warning");
      if (/^\d/.test(args) && !/^\d+[smh](?:\s|$)/i.test(args))
        return ctx.ui.notify("Use /persistent 30m <task> or /persistent 2h <task>.", "warning");
      busy = true;
      try {
        await timer.start(args, ctx);
      } catch (error) {
        ctx.ui.notify(String(error), "error");
      } finally {
        busy = false;
      }
    },
  });
}

export function duration(value) {
  if (value.trim().toLowerCase() === "until-stop") return Infinity;
  const match = /^(\d+)(s|m|h)$/i.exec(value.trim());
  const ms = match && Number(match[1]) * { s: 1000, m: 60000, h: 3600000 }[match[2].toLowerCase()];
  if (!ms || ms > 86400000) throw Error("Choose a duration such as 30m or 2h, up to 24h.");
  return ms;
}
function goalActive(ctx) {
  const entry = ctx.sessionManager
    .getBranch()
    .findLast((e) => e.type === "custom" && e.customType === "pi-persistent");
  return entry?.data?.goal?.status === "active";
}
const focus = [
  "Implement the most important unfinished part. Verify the result with the project's own checks where possible.",
  "Inspect the actual result against the requirements. Find and fix a concrete defect or missing behavior.",
  "Look for an untested edge case or regression. Reproduce it, correct it and verify the fix.",
  "Review the changes for correctness and unnecessary complexity. Improve only where evidence justifies it.",
  "Recheck the end-to-end user experience and compatibility. Address the highest-value remaining issue.",
];
export function timed(pi) {
  let run, last;
  function remaining(r) {
    return Math.min(r.end - Date.now(), r.monotonic - performance.now());
  }
  function label(r) {
    if (!Number.isFinite(r.end)) return "Persistent · until stopped · pass " + r.pass + " · Esc stops";
    const seconds = Math.max(0, Math.ceil(remaining(r) / 1000));
    return (
      "Persistent · " +
      Math.floor(seconds / 60) +
      "m " +
      String(seconds % 60).padStart(2, "0") +
      "s left · pass " +
      r.pass +
      " · Esc stops"
    );
  }
  function end(reason, abort = false) {
    const r = run;
    if (!r) return;
    run = undefined;
    clearTimeout(r.timeout);
    clearInterval(r.clock);
    last = reason + " · " + r.pass + " passes started. Changes remain in " + r.ctx.cwd;
    if (abort) r.ctx.abort();
    r.ctx.ui.setStatus("persistent-timer", undefined);
    r.ctx.ui.notify(last, "info");
  }
  function tick(r) {
    if (run !== r) return;
    if (remaining(r) <= 0) return end("Time limit reached", true);
    r.ctx.ui.setStatus("persistent-timer", label(r));
  }
  function prompt(r) {
    const left = Math.ceil(remaining(r) / 1000);
    return [
      "Persistent work in the current project. Pass " +
        r.pass +
        (Number.isFinite(left) ? " with " + left + " seconds remaining." : " until stopped."),
      "User task: " + r.task,
      focus[(r.pass - 1) % focus.length],
      "Use the existing session, permissions and tools. Stay within the user's task. Preserve unrelated work. Do not deploy, publish, install dependencies or broaden permissions without explicit authorization.",
      "Use prior results. Avoid cosmetic churn and repeated identical checks. If the main work is complete, independently audit it for further useful improvements. Never invent changes to fill time.",
      "Give a concise progress update with evidence and any remaining gaps. The controller decides whether to start another pass. If you cannot continue safely without human input, start the reply with NEEDS_INPUT: and explain why.",
    ].join("\n");
  }
  pi.on("turn_end", (event) => {
    if (!run || event.message.role !== "assistant") return;
    const text = event.message.content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("")
      .trim();
    run.blocked = /^NEEDS_INPUT:/i.test(text);
  });
  pi.on("agent_before_settle", (event, ctx) => {
    const r = run;
    if (!r) return;
    if (event.outcome !== "completed") return end(event.outcome === "aborted" ? "Stopped" : "Model error");
    if (remaining(r) <= 0) return end("Time limit reached");
    if (ctx.sessionManager.getSessionId() !== r.session || goalActive(ctx)) return end("Session or goal changed");
    if (r.blocked) return end("Waiting for your input");
    if (event.continue || ctx.hasPendingMessages() || event.context.pendingMessages?.length) return;
    r.pass++;
    tick(r);
    if (run !== r) return;
    return {
      continue: true,
      entries: [
        {
          type: "custom_message",
          customType: "persistent-pass",
          content: prompt(r),
          display: false,
          details: { pass: r.pass },
        },
      ],
    };
  });
  pi.on("agent_settled", (e) => end(e.aborted ? "Stopped" : "Pi settled"));
  pi.on("input", (e) => {
    if (
      run &&
      e.source !== "extension" &&
      /^(?:stop|pause|cancel|stop working|stop now)[.!]?$/i.test(e.text.trim())
    ) {
      end("Stopped by you", true);
      return { action: "handled" };
    }
  });
  for (const name of ["session_shutdown", "session_tree", "session_start", "model_select"]) {
    pi.on(name, () => {
      if (run) end("Session or model changed", true);
      last = undefined;
    });
  }
  return {
    active: () => !!run,
    status: () => (run ? label(run) + "\n" + run.task : (last ?? "No timed run in this session.")),
    stop(ctx) {
      if (run) end("Stopped by you", true);
      else ctx.ui.notify("No active timed run.", "info");
    },
    async start(args, ctx) {
      const parsed = /^(\d+[smh]|until-stop)(?:\s+([\s\S]+))?$/i.exec(args);
      const value =
        parsed?.[1] ?? (await ctx.ui.input("How long should Pi keep working?", "15m, 30m, 1h or until-stop"));
      if (value === undefined) return;
      const ms = duration(value || "15m");
      const task = (
        parsed?.[2] ??
        (args && !parsed
          ? args
          : await ctx.ui.input(
              "What should Pi keep working on?",
              "Implement the task and keep testing and improving it",
            ))
      )?.trim();
      if (!task) return;
      if (!ctx.model || !ctx.isIdle() || run || ctx.hasPendingMessages() || goalActive(ctx))
        throw Error("Select a model and pause any other goal before starting.");
      const limit = Number.isFinite(ms)
        ? "for up to " + (value || "15m")
        : "until stopped, without a time or cost limit";
      if (
        !(await ctx.ui.confirm(
          "Work directly in this folder " + limit + "?",
          [
            task,
            ctx.cwd,
            ctx.model.provider + "/" + ctx.model.id,
            "Pi can edit this project and use its current tools. Repeated model calls may incur charges.",
            "Esc or /persistent stop ends the run.",
          ].join("\n"),
        ))
      )
        return;
      if (!ctx.isIdle() || run || ctx.hasPendingMessages() || goalActive(ctx)) throw Error("Pi is busy.");
      const r = (run = {
        ctx,
        session: ctx.sessionManager.getSessionId(),
        task,
        end: Date.now() + ms,
        monotonic: performance.now() + ms,
        pass: 1,
      });
      if (Number.isFinite(ms))
        r.timeout = setTimeout(() => {
          if (run === r) end("Time limit reached", true);
        }, ms);
      r.clock = setInterval(() => tick(r), 1000);
      tick(r);
      try {
        pi.sendMessage(
          { customType: "persistent-pass", content: prompt(r), display: false, details: { pass: 1 } },
          { triggerTurn: true },
        );
      } catch (error) {
        end("Could not start");
        throw error;
      }
    },
  };
}
