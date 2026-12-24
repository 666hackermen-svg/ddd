import { LayoutGrid, LogOut, ScrollText, type LucideIcon } from 'lucide-react';
import { Brand } from './ui';

export type View = 'devices' | 'audit';

const ITEMS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'devices', label: 'Devices', icon: LayoutGrid },
  { id: 'audit', label: 'Audit log', icon: ScrollText },
];

interface Props {
  view: View;
  open: boolean;
  onView: (view: View) => void;
  onClose: () => void;
  onSignOut: () => void;
}

export function Sidebar({ view, open, onView, onClose, onSignOut }: Props) {
  return (
    <>
      {open && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel p-5 transition-transform duration-300 ease-out md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-2 pb-10 pt-1">
          <Brand />
        </div>
        <nav className="flex flex-col gap-1">
          {ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                onView(id);
                onClose();
              }}
              aria-current={view === id ? 'page' : undefined}
              className={`focus-ring relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                view === id ? 'bg-raised text-text' : 'text-mute hover:text-text'
              }`}
            >
              {view === id && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-accent" />}
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <button
          onClick={onSignOut}
          className="focus-ring mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-mute hover:text-text"
        >
          <LogOut size={17} />
          Sign out
        </button>
      </aside>
    </>
  );
}
