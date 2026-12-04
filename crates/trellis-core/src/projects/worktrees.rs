use std::fs;
use std::io::ErrorKind;
use std::path::Path;
use std::process::Command;

use crate::contracts::{CommandError, ProjectWorktree};

use super::ProjectValidator;

/// 通过 Git 读取已登记目录关联的工作树，只保留具有有效 Trellis 结构的检出目录。
pub(crate) fn discover_worktrees(
    project_root: &Path,
) -> Result<Vec<ProjectWorktree>, CommandError> {
    if !fs::symlink_metadata(project_root).is_ok_and(|entry| entry.is_dir()) {
        return Ok(Vec::new());
    }
    let git_dir = project_root.join(".git");
    if !fs::symlink_metadata(&git_dir).is_ok_and(|entry| entry.is_dir() || entry.is_file()) {
        return Ok(Vec::new());
    }

    // 显式指定 .git，避免向上发现父仓库或受启动环境中的 Git 目录覆盖影响。
    let mut git = Command::new("git");
    git.arg("--git-dir")
        .arg(git_dir)
        .args(["worktree", "list", "--porcelain", "-z"])
        .env_remove("GIT_COMMON_DIR")
        .env_remove("GIT_WORK_TREE")
        .env("GIT_OPTIONAL_LOCKS", "0");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // 避免桌面应用在 Windows 弹出控制台窗口。
        git.creation_flags(0x0800_0000);
    }
    let output = git.output().map_err(|error| {
        if error.kind() == ErrorKind::NotFound {
            CommandError::new("git-unavailable", "未找到 Git，请确认桌面应用可以运行 Git")
        } else {
            worktree_list_failed()
        }
    })?;
    if !output.status.success() {
        return Err(worktree_list_failed());
    }

    let validator = ProjectValidator::new();
    // Git 用空字段分隔记录。逐条解码，避免单个非 UTF-8 路径影响其他工作树。
    let fields: Vec<_> = output.stdout.split(|byte| *byte == 0).collect();
    Ok(fields
        .split(|field| field.is_empty())
        .filter_map(|record| parse_worktree(record, &validator))
        .collect())
}

/// 从 Git porcelain 记录提取身份，并用项目校验器规范化目录。
fn parse_worktree(record: &[&[u8]], validator: &ProjectValidator) -> Option<ProjectWorktree> {
    let path = std::str::from_utf8(record.first()?.strip_prefix(b"worktree ")?).ok()?;
    let mut head = None;
    let mut branch = None;
    for field in &record[1..] {
        if *field == b"bare" || *field == b"prunable" || field.starts_with(b"prunable ") {
            return None;
        }
        if let Some(value) = field.strip_prefix(b"HEAD ") {
            head = std::str::from_utf8(value).ok();
        } else if let Some(value) = field.strip_prefix(b"branch refs/heads/") {
            branch = std::str::from_utf8(value).ok().map(str::to_owned);
        }
    }
    let head = head?.to_owned();
    let root = Path::new(path);
    if !root.is_absolute() {
        return None;
    }
    let project = validator.validate(root).project?;
    Some(ProjectWorktree {
        id: project.id,
        path: project.project_root.to_str()?.to_owned(),
        branch,
        head,
    })
}

/// 映射 Git 调用失败，避免暴露底层输出。
fn worktree_list_failed() -> CommandError {
    CommandError::new(
        "worktree-list-failed",
        "无法读取 Git 工作树列表，请检查仓库或 Git 版本",
    )
}
