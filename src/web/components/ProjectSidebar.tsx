/**
 * @author wanglinqiao
 * Date 2026/7/23
 * Time 17:46
 */
import {
  CircleOff,
  FolderClock,
  Layers3,
  ListChecks,
  PanelLeftClose,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import type { ProjectListItem } from "../../shared/api";
import { formatDateTime, formatProjectState, formatWatchMode } from "../formatters";
import type { ApplicationUpdaterController } from "../hooks/useApplicationUpdater";
import type { AsyncState, ConsoleMode, EventStreamState } from "../hooks/useProjectConsole";

interface ProjectSidebarProps {
  projects: AsyncState<ProjectListItem[]>;
  applicationVersion: string;
  mode: ConsoleMode;
  selectedProjectId: string | null;
  eventStreamState: EventStreamState;
  busyAction: string | null;
  updater: ApplicationUpdaterController;
  onSelectProject: (projectId: string) => void;
  onRemoveProject: (projectId: string) => void;
  onOpenTaskCenter: () => void;
  onOpenDiscovery: () => void;
  onRetry: () => void;
  onCollapseSidebar: () => void;
}

/** 展示焦点、历史和不可用项目分组导航。 */
export function ProjectSidebar({
  projects,
  applicationVersion,
  mode,
  selectedProjectId,
  eventStreamState,
  busyAction,
  updater,
  onSelectProject,
  onRemoveProject,
  onOpenTaskCenter,
  onOpenDiscovery,
  onRetry,
  onCollapseSidebar,
}: ProjectSidebarProps) {
  const data = projects.data ?? [];
  const [filter, setFilter] = useState("");
  const [selectorOpen, setSelectorOpen] = useState(false);
  const normalizedFilter = filter.trim().toLocaleLowerCase("zh-CN");
  const matches = (item: ProjectListItem) =>
    `${item.project.label}\n${item.project.path}`.toLocaleLowerCase("zh-CN").includes(normalizedFilter);
  const focus = data.filter((item) => item.project.state === "focus");
  const history = data.filter((item) => item.project.state === "history");
  const unavailable = data.filter((item) => item.project.state === "unavailable");
  const filteredProjects = normalizedFilter === "" ? [] : data.filter(matches);
  const activeProjectId = mode === "project" ? selectedProjectId : null;
  const { phase } = updater.state;
  const isCheckBusy = phase === "checking" || phase === "downloading";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "k" ||
        (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']") !== null)
      ) {
        return;
      }
      event.preventDefault();
      setSelectorOpen(true);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <aside className="project-sidebar" aria-label="项目导航">
      <div className="brand-row">
        <div className="brand-icon" aria-hidden="true">
          T
        </div>
        <div className="brand-copy">
          <strong>Trellis Console</strong>
          <span>LOCAL · READ ONLY</span>
          {/* 版本号行：有新版本或待重启时在右侧显示操作按钮 */}
          <span className="brand-version-row">
            <span className="brand-version">当前版本 v{applicationVersion}</span>
            {phase === "available" ? (
              <button
                className="brand-update-button brand-update-button--update"
                type="button"
                onClick={updater.openDialog}
                title="发现新版本，点击查看更新说明"
              >
                更新
              </button>
            ) : phase === "installed" ? (
              <button
                className="brand-update-button brand-update-button--restart"
                type="button"
                onClick={updater.openDialog}
                title="更新已安装，点击选择重启时机"
              >
                <RotateCcw size={10} aria-hidden="true" />
                重启
              </button>
            ) : null}
          </span>
        </div>
        <button
          className="icon-only-button sidebar-toggle-button brand-collapse-button"
          type="button"
          aria-label="折叠侧边栏"
          aria-expanded={true}
          aria-keyshortcuts="Control+B Meta+B"
          title="折叠侧边栏"
          onClick={onCollapseSidebar}
        >
          <PanelLeftClose size={17} aria-hidden="true" />
        </button>
      </div>

      <div className={`connection-chip connection-chip--${eventStreamState}`} aria-live="polite">
        <Radio size={14} aria-hidden="true" />
        {eventStreamState === "connected"
          ? "实时通道已连接"
          : eventStreamState === "unavailable"
            ? "实时通道不可用"
            : "正在连接实时通道"}
      </div>

      <button
        className={`sidebar-mode-button ${mode === "tasks" ? "sidebar-mode-button--active" : ""}`}
        type="button"
        aria-current={mode === "tasks" ? "page" : undefined}
        onClick={onOpenTaskCenter}
      >
        <ListChecks size={16} aria-hidden="true" />
        <span>
          <strong>任务中心</strong>
          <small>跨项目搜索与筛选</small>
        </span>
      </button>

      <button className="primary-button primary-button--wide" type="button" onClick={onOpenDiscovery}>
        <Plus size={16} aria-hidden="true" />
        添加项目
      </button>

      <label className="project-filter">
        <span className="visually-hidden">按项目名称或路径筛选</span>
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="筛选项目名称或路径…"
        />
        <kbd>⌘ / Ctrl K</kbd>
      </label>

      <nav className="project-groups">
        {projects.loading && data.length === 0 ? (
          <div className="sidebar-state">正在读取项目列表…</div>
        ) : projects.error !== null ? (
          <div className="sidebar-state sidebar-state--error" role="alert">
            <span>{projects.error}</span>
            <button type="button" onClick={onRetry}>
              <RefreshCw size={14} aria-hidden="true" />
              重试
            </button>
          </div>
        ) : (
          normalizedFilter !== "" ? (
            <ProjectGroup
              title="筛选结果"
              icon={<Layers3 size={15} aria-hidden="true" />}
              projects={filteredProjects}
              selectedProjectId={activeProjectId}
              busyAction={busyAction}
              filtered
              onSelect={onSelectProject}
              onRemove={onRemoveProject}
            />
          ) : (
            <>
              <ProjectGroup
                title="焦点项目"
                icon={<Layers3 size={15} aria-hidden="true" />}
                projects={focus}
                selectedProjectId={activeProjectId}
                busyAction={busyAction}
                onSelect={onSelectProject}
                onRemove={onRemoveProject}
              />
              <ProjectGroup
                title="历史项目"
                icon={<FolderClock size={15} aria-hidden="true" />}
                projects={history}
                selectedProjectId={activeProjectId}
                busyAction={busyAction}
                onSelect={onSelectProject}
                onRemove={onRemoveProject}
              />
              <ProjectGroup
                title="不可用"
                icon={<CircleOff size={15} aria-hidden="true" />}
                projects={unavailable}
                selectedProjectId={activeProjectId}
                busyAction={busyAction}
                onSelect={onSelectProject}
                onRemove={onRemoveProject}
              />
            </>
          )
        )}
      </nav>

      <footer className="sidebar-footer">
        <div className="sidebar-footer-info">
          <span>{data.length} 个已登记项目</span>
          <span>本机只读桌面客户端</span>
        </div>
        {/* 弱化的检查更新入口，替代原诊断面板中的对应按钮 */}
        <button
          className="sidebar-check-update-button"
          type="button"
          disabled={isCheckBusy}
          onClick={() => void updater.check("manual")}
        >
          <RefreshCw
            className={phase === "checking" ? "spin" : undefined}
            size={11}
            aria-hidden="true"
          />
          {phase === "checking" ? "正在检查…" : "检查更新"}
        </button>
      </footer>
      </aside>
      {selectorOpen ? createPortal(
        <ProjectSelector
          projects={data}
          selectedProjectId={activeProjectId}
          busyAction={busyAction}
          onClose={() => setSelectorOpen(false)}
          onSelect={(projectId) => {
            onSelectProject(projectId);
            setSelectorOpen(false);
          }}
        />,
        document.body,
      ) : null}
    </>
  );
}

interface ProjectGroupProps {
  title: string;
  icon: React.ReactNode;
  projects: ProjectListItem[];
  selectedProjectId: string | null;
  busyAction: string | null;
  filtered?: boolean;
  onSelect: (projectId: string) => void;
  onRemove: (projectId: string) => void;
}

/** 展示一个状态分组中的项目按钮。 */
function ProjectGroup({
  title,
  icon,
  projects,
  selectedProjectId,
  busyAction,
  filtered = false,
  onSelect,
  onRemove,
}: ProjectGroupProps) {
  return (
    <section className={`project-group${filtered ? " project-group--filtered" : ""}`}>
      <header>
        {icon}
        <span>{title}</span>
        <small>{projects.length}</small>
      </header>
      {projects.length === 0 ? (
        <p>暂无项目</p>
      ) : (
        <div className="project-list">
          {projects.map((item) => {
            const active = selectedProjectId === item.project.id;
            const removing = busyAction === `remove:${item.project.id}`;
            return (
              <div className="project-item-row" key={item.project.id}>
                <button
                  className={`project-item ${active ? "project-item--active" : ""}`}
                  type="button"
                  onClick={() => onSelect(item.project.id)}
                  aria-current={active ? "page" : undefined}
                  disabled={busyAction !== null}
                >
                  <span className={`status-dot status-dot--${item.project.state}`} aria-hidden="true" />
                  <span className="project-item-copy">
                    <strong>{item.project.label}</strong>
                  <small>{filtered
                    ? `${formatProjectState(item.project.state)} · ${item.project.path}`
                    : `${formatWatchMode(item.runtime.watchMode)} · ${formatDateTime(item.project.lastIndexedAt)}`}</small>
                  </span>
                  {item.diagnosticCount > 0 ? <span className="count-badge">{item.diagnosticCount}</span> : null}
                </button>
                <button
                  className="project-remove-button"
                  type="button"
                  aria-label={`移除项目：${item.project.label}`}
                  title={`移除项目：${item.project.label}`}
                  disabled={busyAction !== null}
                  onClick={() => onRemove(item.project.id)}
                >
                  {removing ? (
                    <RefreshCw className="spin" size={14} aria-hidden="true" />
                  ) : (
                    <Trash2 size={14} aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface ProjectSelectorProps {
  projects: ProjectListItem[];
  selectedProjectId: string | null;
  busyAction: string | null;
  onClose: () => void;
  onSelect: (projectId: string) => void;
}

/** 通过现有项目选择回调切换项目，不写入登记或项目内容。 */
function ProjectSelector({ projects, selectedProjectId, busyAction, onClose, onSelect }: ProjectSelectorProps) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  const matches = projects.filter((item) =>
    `${item.project.label}\n${item.project.path}`.toLocaleLowerCase("zh-CN").includes(normalizedQuery),
  );

  return (
    <div className="project-selector-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="project-selector"
        role="dialog"
        aria-modal="true"
        aria-label="选择项目"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索项目名称或路径…"
          aria-label="搜索项目名称或路径"
        />
        <div className="project-selector-list" role="listbox" aria-label="项目">
          {matches.map((item) => (
            <button
              key={item.project.id}
              type="button"
              role="option"
              aria-selected={item.project.id === selectedProjectId}
              disabled={busyAction !== null}
              onClick={() => onSelect(item.project.id)}
            >
              <span className={`status-dot status-dot--${item.project.state}`} aria-hidden="true" />
              <span>
                <strong>{item.project.label}</strong>
                <small>{formatProjectState(item.project.state)} · {item.project.path}</small>
              </span>
            </button>
          ))}
          {matches.length === 0 ? <p>没有匹配的项目</p> : null}
        </div>
        <footer><kbd>Esc</kbd> 关闭</footer>
      </section>
    </div>
  );
}
