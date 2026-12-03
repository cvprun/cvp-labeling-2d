import {memo} from 'react';

import {Button} from '@/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/ui/command';
import {ContextMenu, ContextMenuContent, ContextMenuTrigger} from '@/ui/context-menu';
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/ui/tooltip';
import {
  SCENE_NAV,
  TOOL_DEFS,
  TOOL_TIP,
  toolHelpFor,
  type HelpRow,
} from '@/constants/tools';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {EditorTool} from '@/store/annotation-editor';

import HelpRowList, {Kbd} from '@/components/ToolHelp';

/** A class offered in a tool button's right-click class menu. */
export interface ToolClassOption {
  id: string;
  name: string;
  color: string;
  /** Class hotkey digit shown as a keycap, if assigned. */
  hotkey?: string | null;
}

// Extra tooltip row teaching the right-click class menu on tool buttons.
const CLASS_MENU_HELP: readonly HelpRow[] = [
  {label: 'annotate.help.pickToolClass', badges: ['rightclick']},
];

/** Close the open Radix context menu. cmdk items are not Radix menu items, so
 *  picking one does not auto-close the menu; Radix's dismissable layer listens
 *  for Escape at the document level, so a synthetic Escape closes it. */
function closeContextMenu() {
  document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
}

interface ToolSidebarProps {
  activeTool?: EditorTool;
  onToolChange?: (tool: EditorTool) => void;
  availableTools?: EditorTool[];
  /** Tools shown dimmed because no class exists for their geometry; clicking one
   *  still fires onToolChange (the page opens an add-class flow). */
  unconfiguredTools?: EditorTool[];
  /** Currently active class — checked entry in each tool's class menu. */
  activeClassId?: string | null;
  /** Per-tool classes offered in a right-click context menu on the tool
   *  button; tools without an entry (or an empty list) open no menu. */
  toolClassOptions?: Partial<Record<EditorTool, readonly ToolClassOption[]>>;
  /** Fires when a class is picked from a tool's context menu. */
  onToolClassSelect?: (tool: EditorTool, classId: string) => void;
}

function ToolSidebar({
  activeTool = 'select',
  onToolChange,
  availableTools,
  unconfiguredTools,
  activeClassId,
  toolClassOptions,
  onToolClassSelect,
}: ToolSidebarProps) {
  const {t} = useEditorI18n();

  return (
    <TooltipProvider delayDuration={250}>
      <div
        className="flex w-12 flex-col items-center gap-1 border-r bg-background py-2"
        role="toolbar"
        aria-label={t('annotate.title')}
      >
        {TOOL_DEFS.filter(
          ({tool}) => !availableTools || availableTools.includes(tool)
        ).map(({tool, icon: Icon, labelKey, shortcut}) => {
          const isActive = activeTool === tool;
          const isUnconfigured = unconfiguredTools?.includes(tool) ?? false;
          const tip = TOOL_TIP[tool];
          // Match the bottom-left hint overlay's per-tool gestures and scene
          // navigation.
          const helpRows = toolHelpFor(tool);
          const sceneNav = SCENE_NAV;
          const classOptions = toolClassOptions?.[tool];
          const hasClassMenu = !!classOptions && classOptions.length > 0;
          return (
            <ContextMenu key={tool}>
              <Tooltip>
                <ContextMenuTrigger asChild disabled={!hasClassMenu}>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant={isActive ? 'default' : 'ghost'}
                      aria-label={`${t(labelKey as 'annotate.tools.select')} (${shortcut})`}
                      aria-pressed={isActive}
                      onClick={() => onToolChange?.(tool)}
                      className={cn(
                        'h-9 w-9',
                        isUnconfigured && !isActive && 'border border-dashed opacity-50'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                </ContextMenuTrigger>
                <TooltipContent
                  side="right"
                  align="start"
                  sideOffset={8}
                  bubble={false}
                  collisionPadding={8}
                  className="w-60 rounded-lg border bg-popover p-0 text-popover-foreground shadow-md"
                >
                  <div className="flex items-center justify-between border-b px-3 py-2">
                    <span className="text-sm font-semibold">
                      {t(labelKey as 'annotate.tools.select')}
                    </span>
                    <Kbd>{shortcut}</Kbd>
                  </div>
                  <div className="px-3 py-2">
                    <HelpRowList rows={helpRows} />
                  </div>
                  {tip && (
                    <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">
                      {t(tip as 'annotate.help.pointTip')}
                    </p>
                  )}
                  {isUnconfigured && (
                    <p className="border-t px-3 py-2 text-[11px] text-amber-500">
                      {t('annotate.tools.noClass')}
                    </p>
                  )}
                  {hasClassMenu && (
                    <div className="border-t px-3 py-2">
                      <HelpRowList rows={CLASS_MENU_HELP} />
                    </div>
                  )}
                  <div className="border-t px-3 py-2">
                    <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                      {t('annotate.help.sceneNav')}
                    </div>
                    <HelpRowList rows={sceneNav} />
                  </div>
                </TooltipContent>
              </Tooltip>
              {hasClassMenu && (
                <ContextMenuContent className="w-56 p-0">
                  {/* cmdk items are not Radix menu items, so the menu's own
                      typeahead finds nothing and typing stays in the filter
                      input; selection must close the menu itself (below). */}
                  <Command>
                    <CommandInput
                      autoFocus
                      placeholder={t('annotate.tools.classSearch')}
                      className="h-8"
                    />
                    <CommandList className="max-h-52">
                      <CommandEmpty>
                        {t('annotate.tools.classSearchEmpty')}
                      </CommandEmpty>
                      <CommandGroup>
                        {classOptions.map(cls => {
                          const isActiveClass = cls.id === activeClassId;
                          return (
                            <CommandItem
                              key={cls.id}
                              value={cls.name}
                              data-active={isActiveClass || undefined}
                              onSelect={() => {
                                onToolClassSelect?.(tool, cls.id);
                                closeContextMenu();
                              }}
                              className={cn(
                                isActiveClass &&
                                  'bg-primary text-primary-foreground data-[selected=true]:bg-primary data-[selected=true]:text-primary-foreground'
                              )}
                            >
                              <span
                                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                                style={{backgroundColor: cls.color}}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {cls.name}
                              </span>
                              {cls.hotkey && <Kbd>{cls.hotkey}</Kbd>}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </ContextMenuContent>
              )}
            </ContextMenu>
          );
        })}
      </div>
    </TooltipProvider>
  );
}

export default memo(ToolSidebar);
