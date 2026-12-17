import type { ReactNode } from 'react'
import {
  BookOpen as ReadIcon,
  Code as CodeIcon,
  Columns2 as SplitIcon,
  ExternalLink as ExternalIcon,
  Eye as EyeIcon,
  Files as FilesIcon,
  GitBranch as BranchIcon,
  Globe as GlobeIcon,
  Palette as DesignIcon,
  PencilLine as EditIcon,
  Rows2 as UnifiedIcon,
} from 'lucide-react'
import { call, useCall } from './bridge'
import type { Mode } from './CardBody'
import type { DiffStyle } from './changes/DiffView'
import { isMarkdown, isRendered, type View } from './FilePane'
import styles from './App.module.css'

/** The controls at the right of the card's header: the view of the file or diff, then the mode,
    then where else to open what's shown. */
export function CardActions({ mode, onMode, root, repo, file, view, onView, diffStyle, onDiffStyle, changes, doop, editor, url }: {
  mode: Mode
  onMode: (mode: Mode) => void
  root: string | null
  repo: string | null
  file: string | null
  view: View
  onView: (view: View) => void
  diffStyle: DiffStyle
  onDiffStyle: (style: DiffStyle) => void
  /** The number of changed files, null while not read. */
  changes: number | null
  /** Doop is set, so there is a Design mode. */
  doop: boolean
  /** The editor "Open in" uses. */
  editor: { name: string; path: string } | null
  /** The address shown in the browser or Design mode. */
  url: string | null
}) {
  // The repo's page on GitHub, its branch's once pushed: null outside a repo or without one.
  const github = useCall<string>('github', repo)
  return (
    <div className={styles.actions}>
      {mode === 'files' && file && isRendered(file) && (
        <div className={styles.segmented}>
          {/* Markdown is read or edited, with its page beside, as in Obsidian; HTML and SVG
              show rendered or as their source. */}
          <Choice on={view === 'preview'} title={isMarkdown(file) ? 'Read (⌘E)' : 'Preview (⌘E)'} onClick={() => onView('preview')}>
            {isMarkdown(file) ? <ReadIcon /> : <EyeIcon />}
          </Choice>
          {isMarkdown(file) ? (
            <Choice on={view !== 'preview'} title="Edit (⌘E)" onClick={() => onView('split')}>
              <EditIcon />
            </Choice>
          ) : (
            <Choice on={view === 'source'} title="Source (⌘E)" onClick={() => onView('source')}>
              <CodeIcon />
            </Choice>
          )}
        </div>
      )}
      {mode === 'changes' && (
        <div className={styles.segmented}>
          <Choice on={diffStyle === 'split'} title="Side by Side" onClick={() => onDiffStyle('split')}>
            <SplitIcon />
          </Choice>
          <Choice on={diffStyle === 'unified'} title="Inline" onClick={() => onDiffStyle('unified')}>
            <UnifiedIcon />
          </Choice>
        </div>
      )}
      {root && (
        <>
          {mode !== 'browser' && mode !== 'design' && <span className={styles.separator} />}
          <div className={styles.segmented}>
            <Choice on={mode === 'files'} title="Files" onClick={() => onMode('files')}>
              <FilesIcon />
            </Choice>
            {repo && (
              <Choice on={mode === 'changes'} title="Changes" onClick={() => onMode('changes')}>
                <BranchIcon />
                {!!changes && <b className={styles.badge}>{changes}</b>}
              </Choice>
            )}
            <Choice on={mode === 'browser'} title="Browser" onClick={() => onMode('browser')}>
              <GlobeIcon />
            </Choice>
            {doop && (
              <Choice on={mode === 'design'} title="Design" onClick={() => onMode('design')}>
                <DesignIcon />
              </Choice>
            )}
          </div>
        </>
      )}
      {/* The modes show in this window; what follows opens elsewhere, so a line between. */}
      {((editor && (file || root)) || mode === 'browser' || mode === 'design') && <span className={styles.separator} />}
      {editor && (file || root) && mode !== 'browser' && mode !== 'design' && (
        <div className={styles.segmented}>
          <button title={`Open in ${editor.name}`} onClick={() => call('openInEditor', file ?? root)}>
            <img className={styles.appIcon} src={`trike://appicon${editor.path}`} alt="" />
          </button>
          <button title="Reveal in Finder" onClick={() => call('revealInFinder', file ?? root)}>
            <img className={styles.appIcon} src="trike://appicon/System/Library/CoreServices/Finder.app" alt="" />
          </button>
          {github && (
            <button title="Open on GitHub" onClick={() => call('openURL', github)}>
              <GitHubMark />
            </button>
          )}
        </div>
      )}
      {(mode === 'browser' || mode === 'design') && (
        <div className={styles.segmented}>
          <button title="Open in Default Browser" disabled={!url} onClick={() => url && call('openURL', url)}>
            <ExternalIcon />
          </button>
        </div>
      )}
    </div>
  )
}

/** One of a segmented control's buttons, marked while it's the one chosen. */
function Choice({ on, title, onClick, children }: { on: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={on ? styles.on : undefined} title={title} onClick={onClick}>
      {children}
    </button>
  )
}

/** GitHub's mark (Octicons' mark-github, MIT), in the header's colour; 12px, as its circle
    fills its box where Lucide's leave a margin. */
function GitHubMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden data-mark>
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  )
}
