import { GitBranch, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ProjectWorktree } from "../../shared/api";
import { ApiClientError, fetchProjectWorktrees } from "../api-client";

interface WorktreeTabsProps {
  projectId: string;
  activePath: string;
  panelId: string;
  busyAction: string | null;
  refreshGeneration: number;
  onSwitch: (worktreeId: string) => void;
  children: ReactNode;
}

/** 在项目详情内展示同仓库的工作树，支持用方向键浏览标签。 */
export function WorktreeTabs({
  projectId,
  activePath,
  panelId,
  busyAction,
  refreshGeneration,
  onSwitch,
  children,
}: WorktreeTabsProps) {
  const tabListRef = useRef<HTMLDivElement>(null);
  const [worktrees, setWorktrees] = useState<ProjectWorktree[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [retryGeneration, setRetryGeneration] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    /** 读取标签列表，丢弃已经离开项目时返回的结果。 */
    async function loadWorktrees() {
      try {
        const result = await fetchProjectWorktrees(projectId, controller.signal);
        if (controller.signal.aborted) return;
        setWorktrees(result);
        setError(null);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof ApiClientError ? reason.message : "读取 Worktree 列表失败");
        }
      }
    }
    void loadWorktrees();
    return () => controller.abort();
  }, [projectId, refreshGeneration, retryGeneration]);

  const selected = worktrees.find((worktree) => worktree.path === activePath);
  const showTabs = worktrees.length > 1 || (worktrees.length > 0 && selected === undefined);

  /** 方向键只移动焦点，按 Enter 或空格才切换工作树。 */
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = worktrees.length;
    const nextIndex = {
      ArrowLeft: (index - 1 + count) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (nextIndex !== undefined) {
      event.preventDefault();
      tabListRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[nextIndex]?.focus();
    }
  }

  return (
    <>
      {showTabs ? (
        <div className="worktree-tabs" ref={tabListRef} role="tablist" aria-label="Worktree">
          {worktrees.map((worktree, index) => {
            const active = selected?.id === worktree.id;
            const switching = busyAction === `worktree:${worktree.id}`;
            return (
              <button
                className={active ? "active" : undefined}
                key={worktree.id}
                type="button"
                role="tab"
                id={`${panelId}-${worktree.id}`}
                aria-selected={active}
                aria-controls={panelId}
                aria-disabled={busyAction !== null}
                tabIndex={active || (selected === undefined && index === 0) ? 0 : -1}
                title={worktree.path}
                onKeyDown={(event) => moveFocus(event, index)}
                onClick={() => {
                  if (!active && busyAction === null) {
                    onSwitch(worktree.id);
                  }
                }}
              >
                {switching ? <RefreshCw className="spin" size={14} aria-hidden="true" /> : <GitBranch size={14} aria-hidden="true" />}
                <span>{worktree.branch ?? `游离 HEAD · ${worktree.head.slice(0, 7)}`}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      {error !== null ? (
        <div className="worktree-list-error" role="alert">
          {error}
          <button className="secondary-button" type="button" onClick={() => setRetryGeneration((current) => current + 1)}>
            重试
          </button>
        </div>
      ) : null}
      <div
        className="worktree-panel"
        id={panelId}
        role={showTabs ? "tabpanel" : undefined}
        aria-labelledby={showTabs && selected ? `${panelId}-${selected.id}` : undefined}
      >
        {children}
      </div>
    </>
  );
}
