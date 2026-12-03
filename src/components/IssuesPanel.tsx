import {memo, useMemo, useState} from 'react';

import {Check, ChevronDown, Loader2, MessageSquare, Send, Trash2} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {
  useAddIssueComment,
  useDeleteIssueComment,
  useIssueComments,
} from '@/host/hooks';
import {cn} from '@/ui/cn';
import type {Issue, IssueStatus} from '@/types/dataset';

type Filter = 'all' | 'open' | 'resolved';

interface IssuesPanelProps {
  issues: Issue[];
  selectedIssueId: string | null;
  currentUserId: string | null;
  sampleType: 'image' | 'video';
  onSelectIssue: (id: string | null) => void;
  onSetStatus: (id: string, status: IssueStatus) => void;
  onDeleteIssue: (id: string) => void;
  onSeekFrame: (frame: number) => void;
}

/** Right-of-`@` mailbox, or a fallback label for self / unknown authors. */
function authorLabel(
  email: string | null,
  authorId: string,
  currentUserId: string | null,
  selfLabel: string,
  anonLabel: string
): string {
  if (currentUserId && authorId === currentUserId) return selfLabel;
  if (!email) return anonLabel;
  return email.split('@')[0];
}

/** Compact relative time ("3m", "2h", "5d") localized to the active language. */
function formatRel(iso: string, locale: string): string {
  const then = new Date(iso).getTime();
  const diff = then - Date.now();
  const rtf = new Intl.RelativeTimeFormat(locale, {numeric: 'auto', style: 'short'});
  const sec = Math.round(diff / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return rtf.format(sec, 'second');
  const min = Math.round(sec / 60);
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  const hr = Math.round(min / 60);
  if (Math.abs(hr) < 24) return rtf.format(hr, 'hour');
  const day = Math.round(hr / 24);
  return rtf.format(day, 'day');
}

function IssuesPanel({
  issues,
  selectedIssueId,
  currentUserId,
  sampleType,
  onSelectIssue,
  onSetStatus,
  onDeleteIssue,
  onSeekFrame,
}: IssuesPanelProps) {
  const {t, i18n} = useEditorI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const [reply, setReply] = useState('');

  const {data: comments = [], isLoading: commentsLoading} = useIssueComments(
    selectedIssueId ?? undefined
  );
  const addComment = useAddIssueComment();
  const deleteComment = useDeleteIssueComment();

  const openCount = useMemo(
    () => issues.filter(i => i.status === 'open').length,
    [issues]
  );

  // Stable 1-based numbers (creation order) shared with the canvas pins.
  const numbered = useMemo(
    () => issues.map((issue, index) => ({issue, number: index + 1})),
    [issues]
  );
  const filtered = useMemo(
    () =>
      numbered.filter(({issue}) => (filter === 'all' ? true : issue.status === filter)),
    [numbered, filter]
  );

  const handleSendReply = () => {
    const body = reply.trim();
    if (!body || !selectedIssueId) return;
    addComment.mutate(
      {issueId: selectedIssueId, body},
      {onSuccess: () => setReply('')}
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">
          {t('annotate.issues.countOpen', {count: openCount})}
        </span>
        <div className="flex items-center gap-1">
          {(['all', 'open', 'resolved'] as const).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                'rounded px-1.5 py-0.5 text-[11px]',
                filter === f
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent'
              )}
            >
              {f === 'all'
                ? t('annotate.issues.filterAll')
                : f === 'open'
                  ? t('annotate.issues.open')
                  : t('annotate.issues.resolved')}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">
          {issues.length === 0
            ? t('annotate.issues.empty')
            : t('annotate.issues.emptyFiltered')}
        </p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {filtered.map(({issue, number}) => {
            const expanded = issue.id === selectedIssueId;
            const resolved = issue.status === 'resolved';
            return (
              <li key={issue.id} className={cn(expanded && 'bg-accent/30')}>
                <button
                  type="button"
                  onClick={() => onSelectIssue(expanded ? null : issue.id)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent/50"
                >
                  <span
                    className={cn(
                      'flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold text-white',
                      resolved ? 'bg-emerald-500' : 'bg-amber-500'
                    )}
                  >
                    {resolved ? <Check className="h-3 w-3" /> : number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium">
                        {authorLabel(
                          issue.author_email,
                          issue.author_id,
                          currentUserId,
                          t('annotate.issues.you'),
                          t('annotate.issues.anonymous')
                        )}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatRel(issue.created_at, i18n.language)}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <MessageSquare className="h-2.5 w-2.5" />
                      {t('annotate.issues.commentCount', {count: issue.comment_count})}
                      {sampleType === 'video' && issue.frame_index !== null && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={e => {
                            e.stopPropagation();
                            onSeekFrame(issue.frame_index as number);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              onSeekFrame(issue.frame_index as number);
                            }
                          }}
                          title={t('annotate.issues.goToFrame')}
                          className="rounded bg-muted px-1 hover:bg-accent"
                        >
                          {t('annotate.issues.frame', {frame: issue.frame_index})}
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                      expanded && 'rotate-180'
                    )}
                  />
                </button>

                {expanded && (
                  <div className="px-3 pb-3">
                    <div className="space-y-2 rounded-md border bg-background p-2">
                      {commentsLoading ? (
                        <div className="flex items-center gap-1.5 py-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {t('annotate.issues.loadingComments')}
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {comments.map(comment => {
                            const mine =
                              currentUserId !== null &&
                              comment.author_id === currentUserId;
                            return (
                              <li key={comment.id} className="group text-xs">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium">
                                    {authorLabel(
                                      comment.author_email,
                                      comment.author_id,
                                      currentUserId,
                                      t('annotate.issues.you'),
                                      t('annotate.issues.anonymous')
                                    )}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {formatRel(comment.created_at, i18n.language)}
                                  </span>
                                  {mine && comments.length > 1 && (
                                    <Hint label={t('annotate.issues.deleteComment')}>
                                      <button
                                        type="button"
                                        aria-label={t('annotate.issues.deleteComment')}
                                        onClick={() =>
                                          deleteComment.mutate({
                                            issueCommentId: comment.id,
                                          })
                                        }
                                        className="ml-auto text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </Hint>
                                  )}
                                </div>
                                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                                  {comment.body}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <div className="flex items-end gap-1.5 pt-1">
                        <textarea
                          value={reply}
                          onChange={e => setReply(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                              e.preventDefault();
                              handleSendReply();
                            }
                          }}
                          rows={1}
                          placeholder={t('annotate.issues.replyPlaceholder')}
                          className="min-h-[28px] flex-1 resize-none rounded border bg-background px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-primary"
                        />
                        <Button
                          type="button"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          disabled={addComment.isPending || reply.trim().length === 0}
                          onClick={handleSendReply}
                          aria-label={t('annotate.issues.send')}
                        >
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={resolved ? 'outline' : 'default'}
                        className="h-7 flex-1 text-xs"
                        onClick={() =>
                          onSetStatus(issue.id, resolved ? 'open' : 'resolved')
                        }
                      >
                        {resolved
                          ? t('annotate.issues.reopen')
                          : t('annotate.issues.resolve')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                        onClick={() => onDeleteIssue(issue.id)}
                        aria-label={t('annotate.issues.delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default memo(IssuesPanel);
