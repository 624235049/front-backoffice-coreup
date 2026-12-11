import { Pencil, Pin, PinOff, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type PageNote, useAddNote, useDeleteNote, useSetTags, useUpdateNote } from '../api';
import { useChatTime } from '../lib/time';

const NOTE_MAX = 2000;
const TAG_MAX = 40;
const TAGS_MAX = 20;
const fieldCls =
  'rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Small tag chips for a list row; past `max` a "+N". */
export function TagChips({ tags, max = 3 }: { tags: string[]; max?: number }) {
  if (tags.length === 0) return null;
  return (
    <span className="flex min-w-0 items-center gap-1 overflow-hidden" data-testid="row-tags">
      {tags.slice(0, max).map((tag) => (
        <span
          key={tag}
          className="max-w-[8rem] shrink truncate rounded-full bg-primary/10 px-1.5 py-px text-[0.68rem] font-medium text-primary"
        >
          {tag}
        </span>
      ))}
      {tags.length > max ? (
        <span className="shrink-0 text-[0.68rem] text-muted-foreground">+{tags.length - max}</span>
      ) : null}
    </span>
  );
}

/** "แท็ก": the team's labels on the chat (e.g. the shop the contact belongs to); × takes one off, type or pick one the team already uses. */
export function TagsSection({ id, tags, allTags }: { id: string; tags: string[]; allTags: string[] }) {
  const { t } = useTranslation('pageInbox');
  const set = useSetTags();
  const [text, setText] = useState('');
  const typed = text.trim();
  const has = (name: string) => tags.some((x) => x.toLowerCase() === name.toLowerCase());
  const full = tags.length >= TAGS_MAX;
  const add = () => {
    if (!typed || has(typed) || full) return;
    // the same spelling as a tag in use, so the filter finds both chats
    const name = allTags.find((x) => x.toLowerCase() === typed.toLowerCase()) ?? typed;
    set.mutate({ id, tags: [...tags, name] }, { onSuccess: () => setText('') });
  };
  return (
    <section className="mt-4 grid grid-cols-1 gap-2 border-t pt-3" data-testid="tags-section">
      <h3 className="text-sm font-semibold">{t('tags.title')}</h3>
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-primary/10 py-0.5 pl-2.5 pr-0.5 text-xs font-medium text-primary"
              data-testid="tag"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-background"
                aria-label={t('tags.remove', { name: tag })}
                disabled={set.isPending}
                onClick={() => set.mutate({ id, tags: tags.filter((x) => x !== tag) })}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{t('tags.empty')}</p>
      )}
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          list={`tags-${id}`}
          maxLength={TAG_MAX}
          disabled={full}
          placeholder={full ? t('tags.max') : t('tags.placeholder')}
          aria-label={t('tags.placeholder')}
          className={cn(fieldCls, 'h-9 min-w-0 flex-1')}
          data-testid="tag-input"
        />
        <datalist id={`tags-${id}`}>
          {allTags
            .filter((x) => !has(x))
            .map((x) => (
              <option key={x} value={x} />
            ))}
        </datalist>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="h-9"
          disabled={!typed || has(typed) || full || set.isPending}
          aria-label={t('tags.add')}
          data-testid="tag-add"
        >
          <Plus aria-hidden />
        </Button>
      </form>
    </section>
  );
}

function NoteItem({ id, note }: { id: string; note: PageNote }) {
  const { t } = useTranslation('pageInbox');
  const clock = useChatTime(t);
  const update = useUpdateNote();
  const remove = useDeleteNote();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [deleting, setDeleting] = useState(false);
  return (
    <li
      className={cn(
        'grid grid-cols-1 gap-1 rounded-md p-2',
        note.pinned ? 'bg-warning/10 ring-1 ring-warning/40' : 'bg-muted/60',
      )}
      data-testid="note"
    >
      {editing ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim())
              update.mutate(
                { id, noteId: note.id, text: text.trim() },
                { onSuccess: () => setEditing(false) },
              );
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={NOTE_MAX}
            rows={3}
            aria-label={t('notes.edit')}
            className={cn(fieldCls, 'py-1.5')}
            // biome-ignore lint/a11y/noAutofocus: the person just pressed "แก้ไข" on this note
            autoFocus
          />
          <div className="flex justify-end gap-1.5">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              {t('notes.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={update.isPending || !text.trim()}>
              {t('notes.save')}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {note.pinned ? (
            <span className="inline-flex items-center gap-1 text-[0.7rem] font-medium text-warning">
              <Pin className="size-3" aria-hidden />
              {t('notes.pinned')}
            </span>
          ) : null}
          <p className="whitespace-pre-wrap break-words text-sm">{note.text}</p>
          <div className="flex items-center gap-0.5">
            <span className="min-w-0 flex-1 text-[0.7rem] text-muted-foreground">
              {note.authorName} · {clock.full(note.createdAt)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={note.pinned ? t('notes.unpin') : t('notes.pin')}
              title={note.pinned ? t('notes.unpin') : t('notes.pin')}
              disabled={update.isPending}
              onClick={() => update.mutate({ id, noteId: note.id, pinned: !note.pinned })}
              data-testid="note-pin"
            >
              {note.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('notes.edit')}
              title={t('notes.edit')}
              onClick={() => {
                setText(note.text);
                setEditing(true);
              }}
              data-testid="note-edit"
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('notes.delete')}
              title={t('notes.delete')}
              onClick={() => setDeleting(true)}
              data-testid="note-delete"
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('notes.deleteConfirm')}
        description={note.text}
        confirmLabel={t('notes.delete')}
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate({ id, noteId: note.id }, { onSuccess: () => setDeleting(false) })}
      />
    </li>
  );
}

/** "โน้ต" like LINE OA Manager: the team's own notes (never sent to the customer), pinned first, who and when, pin / edit / delete in place. */
export function NotesSection({ id, notes }: { id: string; notes: PageNote[] }) {
  const { t } = useTranslation('pageInbox');
  const [text, setText] = useState('');
  const add = useAddNote();
  return (
    <section
      className="mt-4 grid grid-cols-1 gap-2 border-t pt-3"
      data-testid="notes-section"
      id="chat-notes"
    >
      <h3 className="text-sm font-semibold">
        {t('notes.title')}
        {notes.length > 0 ? ` (${notes.length})` : ''}
      </h3>
      <p className="text-xs text-muted-foreground">{t('notes.hint')}</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('notes.placeholder')}
        aria-label={t('notes.placeholder')}
        maxLength={NOTE_MAX}
        rows={3}
        className={cn(fieldCls, 'py-1.5')}
        data-testid="note-text"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={text.trim() === '' || add.isPending}
        onClick={() => add.mutate({ id, text: text.trim() }, { onSuccess: () => setText('') })}
        data-testid="note-add"
      >
        {t('notes.add')}
      </Button>
      {notes.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('notes.empty')}</p>
      ) : (
        <ul className="grid gap-2" data-testid="note-list">
          {notes.map((n) => (
            <NoteItem key={n.id} id={id} note={n} />
          ))}
        </ul>
      )}
    </section>
  );
}
