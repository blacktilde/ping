<script lang="ts">
  import {
    isDarkTheme,
    isTextured,
    previewTheme,
    resolve,
    setTheme,
    theme,
    THEMES,
    type ThemeChoice,
    type ThemeName
  } from '../lib/theme.svelte'

  /**
   * A grid of every theme, each card a miniature window painted in that theme. Hovering or
   * focusing a card previews it across the whole app; clicking applies it at once. Cancel (or
   * Escape) puts back the theme that was chosen when the picker opened.
   */
  interface Props {
    onClose: () => void
  }

  let { onClose }: Props = $props()

  type Filter = 'all' | 'dark' | 'light' | 'textured'

  interface Entry {
    choice: ThemeChoice
    label: string
    dark: boolean
    textured: boolean
  }

  // Captured once: the picker's whole job is to be able to go back to it.
  const original: ThemeChoice = theme.choice
  const originalLabel = labelOf(original)

  let query = $state('')
  let filter = $state<Filter>('all')
  let dialog = $state<HTMLDivElement>()
  let search = $state<HTMLInputElement>()
  const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  // Set once the picker starts to close: a focus or pointer event that lands on a card while the
  // dialog is being torn down must not preview a theme after the choice is made.
  let closing = false

  const entries: Entry[] = [
    { choice: 'system', label: 'System', dark: false, textured: false },
    ...THEMES.map(({ name, label }) => ({
      choice: name,
      label,
      dark: isDarkTheme(name),
      textured: isTextured(name)
    }))
  ]

  function labelOf(choice: ThemeChoice): string {
    return choice === 'system' ? 'System' : (THEMES.find((entry) => entry.name === choice)?.label ?? choice)
  }

  function matchesFilter(entry: Entry, which: Filter): boolean {
    if (which === 'dark') return entry.choice !== 'system' && entry.dark
    if (which === 'light') return entry.choice !== 'system' && !entry.dark
    if (which === 'textured') return entry.textured
    return true
  }

  const shown = $derived.by(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter(
      (entry) => matchesFilter(entry, filter) && (!needle || entry.label.toLowerCase().includes(needle))
    )
  })

  const filters: { id: Filter; label: string; count: number }[] = (
    [
      ['all', 'All'],
      ['dark', 'Dark'],
      ['light', 'Light'],
      ['textured', 'Textured']
    ] as const
  ).map(([id, label]) => ({ id, label, count: entries.filter((entry) => matchesFilter(entry, id)).length }))

  const systemNow = $derived(labelOf(resolve('system')))

  const hint = $derived.by(() => {
    if (theme.preview && theme.preview !== resolve(theme.choice)) {
      return `Previewing ${labelOf(theme.preview)}. Click to apply it, or press Enter to apply it and close.`
    }
    if (theme.choice === 'system') {
      return `Following your system, which shows ${systemNow} right now.`
    }
    return 'Hover a theme or move with the arrow keys to preview it. Click to apply; Enter applies and closes.'
  })

  /*
   * Pointer previews follow pointermove, not mouseenter: Chromium sends enter events to whatever
   * lands under a resting pointer when the grid opens or scrolls, which would preview a card the
   * user never pointed at and override the one they reached with the arrow keys.
   */
  function preview(entry: Entry): void {
    if (!closing) {
      previewTheme(resolve(entry.choice))
    }
  }

  function pick(entry: Entry): void {
    setTheme(entry.choice)
  }

  function close(): void {
    closing = true
    previewTheme(null)
    onClose()
    returnFocus?.focus()
  }

  function cancel(): void {
    close()
    setTheme(original)
  }

  $effect(() => {
    queueMicrotask(() => search?.focus())
    // Leaving by any other route still clears a preview, so the app never stays painted in a
    // theme nobody chose. Not after close(), which has cleared it already: Svelte hands a teardown
    // the state from before the change that removed the picker, so clearing here after Enter would
    // repaint the old theme over the one just chosen.
    return () => {
      if (!closing) {
        previewTheme(null)
      }
    }
  })

  /** Arrow keys walk the grid by its rendered columns, so the step matches what the eye sees. */
  function moveFocus(event: KeyboardEvent): void {
    const cards = [...(dialog?.querySelectorAll<HTMLButtonElement>('[data-role="theme-card"]') ?? [])]
    const current = cards.indexOf(document.activeElement as HTMLButtonElement)
    if (cards.length === 0) {
      return
    }
    const columns = Math.max(
      1,
      cards.filter((card) => card.offsetTop === cards[0].offsetTop).length
    )
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
    if (step === undefined) {
      return
    }
    // From the search field, Down enters the grid at the first card.
    const next = current === -1 ? 0 : current + step
    if (current === -1 && event.key !== 'ArrowDown') {
      return
    }
    if (next >= 0 && next < cards.length) {
      event.preventDefault()
      cards[next].focus()
      cards[next].scrollIntoView({ block: 'nearest' })
    }
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancel()
    } else if (event.key === 'Tab') {
      // A modal: Tab cycles through the dialog's own controls rather than the page behind it.
      const focusable = [
        ...(dialog?.querySelectorAll<HTMLElement>('button, input') ?? [])
      ].filter((element) => !element.hasAttribute('disabled'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    } else if (event.key === 'Enter' && !event.isComposing) {
      // Enter commits: on a card it applies that theme, in the search field the first match
      // (the one the search is previewing), and either way the picker closes. A click applies
      // and stays open, for comparing; Enter is the keyboard's way to be done.
      const active = document.activeElement as HTMLElement | null
      const card = active?.closest<HTMLElement>('[data-role="theme-card"]')
      const choice = card ? card.dataset.themeChoice : active === search ? shown[0]?.choice : undefined
      if (choice) {
        event.preventDefault()
        close()
        setTheme(choice as ThemeChoice)
      }
    } else if (event.key.startsWith('Arrow')) {
      moveFocus(event)
    }
  }

  // While a search narrows the grid, preview its first match: that is what Enter will apply.
  $effect(() => {
    const first = query.trim() ? shown[0] : undefined
    if (!closing && document.activeElement === search) {
      previewTheme(first ? resolve(first.choice) : null)
    }
  })
</script>

{#snippet miniature(name: ThemeName, half: '' | 'left' | 'right')}
  <!-- A window in miniature: sidebar, URL bar with its Send button, and a response panel. -->
  <span
    data-theme-swatch={name}
    aria-hidden="true"
    class="absolute inset-0 flex gap-1.5 p-2.5 {half === 'left'
      ? '[clip-path:polygon(0_0,58%_0,42%_100%,0_100%)]'
      : half === 'right'
        ? '[clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]'
        : ''}"
  >
    <span class="flex w-[30%] flex-col gap-1.5 rounded border border-line bg-panel px-1.5 py-2">
      <span class="h-[3px] w-[70%] rounded-full bg-fg-faint"></span>
      <span class="h-[3px] w-[85%] rounded-full bg-verb-get"></span>
      <span class="h-[3px] w-[60%] rounded-full bg-verb-post"></span>
      <span class="h-[3px] w-[75%] rounded-full bg-verb-delete"></span>
    </span>
    <span class="flex flex-1 flex-col gap-1.5">
      <span class="flex h-4 items-center justify-end rounded border border-line bg-panel px-[3px]">
        <span class="h-2.5 w-6 rounded-sm bg-accent"></span>
      </span>
      <span class="flex flex-1 flex-col gap-1.5 rounded border border-line bg-panel px-2 py-2">
        <span class="h-[3px] w-[40%] rounded-full bg-fg"></span>
        <span class="h-[3px] w-[72%] rounded-full bg-verb-post"></span>
        <span class="h-[3px] w-[56%] rounded-full bg-verb-get"></span>
        <span class="h-[3px] w-[64%] rounded-full bg-fg-muted"></span>
      </span>
    </span>
  </span>
{/snippet}

<!--
  A lighter backdrop than other dialogs, and no blur: the app behind is the preview, so it has to
  stay legible around the picker.
-->
<div class="fixed inset-0 z-50 flex animate-fade items-center justify-center bg-black/20 p-6">
  <button
    type="button"
    aria-label="Cancel and close"
    tabindex="-1"
    class="absolute inset-0 h-full w-full cursor-default"
    onclick={cancel}
  ></button>
  <div
    bind:this={dialog}
    data-role="theme-picker"
    role="dialog"
    aria-modal="true"
    aria-labelledby="theme-picker-title"
    tabindex="-1"
    onkeydown={onKeydown}
    class="motion-rise relative z-10 flex max-h-[min(680px,100%)] w-full max-w-[940px] flex-col
           overflow-hidden rounded-xl border border-line bg-panel shadow-2xl backdrop-blur-xl"
  >
    <div class="flex flex-col gap-3.5 border-b border-line px-5 pb-3.5 pt-5">
      <div class="flex items-start justify-between gap-4">
        <div class="flex flex-col gap-1">
          <h2 id="theme-picker-title" class="text-base font-semibold text-fg">Theme</h2>
          <p class="text-[13px] text-fg-muted" aria-live="polite">{hint}</p>
        </div>
        <button
          type="button"
          aria-label="Cancel and close"
          onclick={cancel}
          class="rounded-md p-1.5 text-fg-faint transition hover:bg-line/60 hover:text-fg"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <label
          class="flex min-w-56 flex-1 items-center gap-2 rounded-lg border border-line bg-base px-3
                 transition focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/15"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 shrink-0 text-fg-faint"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span class="sr-only">Search themes</span>
          <input
            bind:this={search}
            bind:value={query}
            data-role="theme-search"
            type="text"
            placeholder="Search themes"
            spellcheck="false"
            class="h-9 min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-faint"
          />
        </label>
        <div role="group" aria-label="Filter themes" class="flex gap-0.5 rounded-lg border border-line bg-base p-[3px]">
          {#each filters as option (option.id)}
            <button
              type="button"
              aria-pressed={filter === option.id}
              onclick={() => (filter = option.id)}
              class="rounded-md px-3 py-1 text-xs font-medium transition
                     {filter === option.id
                ? 'bg-panel text-fg shadow-sm ring-1 ring-line'
                : 'text-fg-muted hover:text-fg'}"
            >
              {option.label}
              <span class="tabular font-normal opacity-60">{option.count}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>

    <div
      class="grid min-h-0 flex-1 auto-rows-max grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3.5
             overflow-y-auto px-5 pb-5 pt-4"
      onpointerleave={() => previewTheme(null)}
      onfocusout={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) previewTheme(null)
      }}
      role="presentation"
    >
      {#each shown as entry (entry.choice)}
        {@const selected = theme.choice === entry.choice}
        <button
          type="button"
          data-role="theme-card"
          data-theme-choice={entry.choice}
          aria-pressed={selected}
          onclick={() => pick(entry)}
          onpointermove={() => preview(entry)}
          onfocus={() => preview(entry)}
          class="group flex flex-col overflow-hidden rounded-xl border border-line bg-base text-left
                 transition duration-150 hover:-translate-y-0.5 hover:shadow-lg
                 {selected ? 'ring-2 ring-accent' : 'hover:ring-1 hover:ring-fg-faint'}"
        >
          <span class="relative block h-28 overflow-hidden">
            {#if entry.choice === 'system'}
              {@render miniature('light', 'left')}
              {@render miniature('dark', 'right')}
            {:else}
              {@render miniature(entry.choice as ThemeName, '')}
            {/if}
            {#if selected}
              <span
                class="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent
                       text-on-accent shadow"
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="m5 12 5 5 9-10" />
                </svg>
              </span>
            {/if}
          </span>
          <span class="flex flex-col gap-0.5 border-t border-line px-3 py-2.5">
            <span class="text-[13px] font-medium text-fg">{entry.label}</span>
            <span class="text-[11px] text-fg-faint">
              {#if entry.choice === 'system'}
                follows your OS · now {systemNow}
              {:else}
                {entry.dark ? 'dark' : 'light'}{entry.textured ? ' · textured' : ''}
              {/if}
            </span>
          </span>
        </button>
      {:else}
        <p class="col-span-full py-14 text-center text-sm text-fg-muted">
          No theme matches “{query.trim()}”.
        </p>
      {/each}
    </div>

    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-5 py-3 text-xs text-fg-faint">
      <span class="flex items-center gap-1.5">
        <kbd class="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">← → ↑ ↓</kbd>
        Preview
      </span>
      <span class="flex items-center gap-1.5">
        <kbd class="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">Enter</kbd>
        Apply and close
      </span>
      <span class="flex items-center gap-1.5">
        <kbd class="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">Esc</kbd>
        Keep {originalLabel}
      </span>
      <span class="flex-1"></span>
      <button
        type="button"
        data-role="theme-cancel"
        onclick={cancel}
        class="rounded-lg border border-line px-4 py-2 text-sm text-fg-muted transition
               hover:border-fg-muted hover:text-fg"
      >
        Cancel
      </button>
      <button
        type="button"
        data-role="theme-done"
        onclick={close}
        class="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent transition hover:brightness-110"
      >
        Done
      </button>
    </div>
  </div>
</div>
