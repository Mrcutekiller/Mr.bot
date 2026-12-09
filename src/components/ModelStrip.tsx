import { useMemo, useState } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { modelLabel } from "@/lib/model-label";
import { modelSelectionForPick } from "@/lib/model-choices";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { currentTaskBot, type Bot, type InstanceInfo } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { approvalModeFor, modelSwitchNeedsAsk } from "../../shared/approval-mode";

import { ConfirmDialog } from "./ConfirmDialog";
import { InstanceProviderMark } from "./ProviderIcons";

/** One row group per connection state: connected AIs first, then custom models and providers that need setup. */
const MAX_PER_GROUP = 12;

interface StripChip {
  key: string;
  instance: InstanceInfo;
  model: string;
  label: string;
  selectable: boolean;
}

interface StripGroup {
  label: string;
  dot: string;
  chips: StripChip[];
}

export function modelStripGroups(instances: readonly InstanceInfo[]): StripGroup[] {
  const added: StripChip[] = [], connected: StripChip[] = [], unconnected: StripChip[] = [];
  for (const instance of instances) {
    for (const option of instance.models.options) {
      const chip: StripChip = {
        key: `${instance.instanceId}:${option.id}`,
        instance,
        model: option.id,
        label: modelLabel(instance, option.id),
        selectable: !instance.policy && option.orgBlocked !== true,
      };
      if (instance.snapshot.state === "available") connected.push(chip);
      else if (option.custom) added.push(chip);
      else unconnected.push(chip);
    }
  }
  const groups: StripGroup[] = [];
  if (connected.length > 0) groups.push({ label: t("modelStrip.connected"), dot: "bg-success", chips: connected });
  if (added.length > 0) groups.push({ label: t("modelStrip.addedInCode"), dot: "bg-accent", chips: added });
  if (unconnected.length > 0) groups.push({ label: t("modelStrip.notConnected"), dot: "bg-ink-tertiary", chips: unconnected });
  return groups;
}

function chipTitle(chip: StripChip, busy: boolean): string {
  return busy ? `${chip.label} · ${t("model.threadBusy")}` : chip.label;
}

/** The models this conversation can switch to, across every AI account, as one band above the chat. A chip switches
 * this conversation's model the way the header's picker does. */
export function ModelStrip({ bot }: { bot: Bot }) {
  const state = useStoreSelector((s) => ({ instances: s.instances }), sameFields);
  const dispatch = useStoreDispatch();
  const ownerOrAdmin = useOwnerOrAdmin();
  const selection = bot.modelSelection;
  const busy = Boolean(bot.busy);
  const [pending, setPending] = useState<StripChip | null>(null);

  const groups = useMemo(() => modelStripGroups(state.instances), [state.instances]);

  if (groups.length === 0) return null;

  const current = (chip: StripChip) => selection.instanceId === chip.instance.instanceId && selection.model === chip.model;
  const apply = (chip: StripChip, resetApproval: boolean) => {
    dispatch({
      type: "setModel",
      botId: bot.id,
      threadId: bot.threadId,
      updateBotDefault: ownerOrAdmin === true,
      selection: modelSelectionForPick(selection, chip.instance, chip.model),
      ...(resetApproval ? { resetApprovalToAsk: true } : {}),
    });
  };
  const pick = (chip: StripChip) => {
    if (busy || !chip.selectable) return;
    const target = currentTaskBot(bot, bot.threadId);
    if (modelSwitchNeedsAsk(approvalModeFor(target),
      state.instances.find((candidate) => candidate.instanceId === selection.instanceId)?.driverKind,
      chip.instance.driverKind)) {
      setPending(chip);
      return;
    }
    apply(chip, false);
  };

  return (
    <div
      data-look="model-strip"
      role="group"
      aria-label={t("modelStrip.aria")}
      className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-hairline/40 bg-app px-4 py-1.5"
    >
      {groups.map((group) => (
        <div key={group.label} className="flex min-w-0 shrink-0 items-center gap-1.5">
          <span className="shrink-0 text-[12px] leading-4 text-ink-tertiary">{group.label}</span>
          {group.chips.slice(0, MAX_PER_GROUP).map((chip) => {
            const selected = current(chip);
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={selected}
                disabled={busy || !chip.selectable}
                title={chipTitle(chip, busy)}
                onClick={() => pick(chip)}
                className={cn(
                  "ui-pill shrink-0 disabled:cursor-not-allowed",
                  selected && "border-accent/60 bg-control text-ink",
                )}
              >
                <InstanceProviderMark instance={chip.instance} size={14} subtle />
                <span className="max-w-[180px] truncate">{chip.label}</span>
                <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", group.dot)} />
              </button>
            );
          })}
          {group.chips.length > MAX_PER_GROUP && (
            <span className="ui-chip shrink-0 text-ink-tertiary">{t("modelStrip.more", { count: group.chips.length - MAX_PER_GROUP })}</span>
          )}
        </div>
      ))}
      <ConfirmDialog
        open={pending !== null && !busy}
        title={t("model.providerSwitch.title")}
        body={t(ownerOrAdmin === true ? "model.providerSwitch.botBody" : "model.providerSwitch.threadBody", { model: pending ? modelLabel(pending.instance, pending.model) : "" })}
        tone="neutral"
        confirmLabel={t("model.providerSwitch.confirm")}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending && !busy) apply(pending, true);
          setPending(null);
        }}
      />
    </div>
  );
}
