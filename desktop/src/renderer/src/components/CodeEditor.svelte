<script lang="ts">
  import { onMount } from 'svelte'
  import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state'
  import { EditorView } from '@codemirror/view'
  import { basicSetup } from 'codemirror'
  import { json, jsonParseLinter } from '@codemirror/lang-json'
  import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
  import { linter } from '@codemirror/lint'
  import { tags } from '@lezer/highlight'
  import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
  import { applyCompletion, openPlaceholder } from '../lib/completion'
  import { currentOptions } from '../lib/completion.svelte'
  import { isDark, theme } from '../lib/theme.svelte'

  interface Props {
    value?: string
    language?: 'json' | 'plain'
    label?: string
    readonly?: boolean
    /** Horizontal inset for the editor, including its line-number gutter. */
    pad?: string
    /** Offer `{{name}}` completion: the text is interpolated when the request is sent. */
    variables?: boolean
  }

  let {
    value = $bindable(''),
    language = 'plain',
    label = 'Request body',
    readonly = false,
    pad = '',
    variables = false
  }: Props = $props()

  let host: HTMLDivElement
  let view: EditorView | undefined
  // The text the editor holds, as last read into or out of it. Comparing an incoming value
  // with this is free; comparing it with the document means serialising the whole document,
  // which on a large body costs tens of milliseconds on every keystroke.
  let current = value

  // Size and surface: the editor sits transparent on whatever panel holds it.
  const appearance = EditorView.theme({
    '&': { height: '100%', fontSize: '13px', backgroundColor: 'transparent' },
    '.cm-scroller': {
      fontFamily: 'var(--font-mono)',
      overflow: 'auto'
    },
    '.cm-content': { padding: '12px 0' },
    '.cm-gutters': { backgroundColor: 'transparent', border: 'none' }
  })

  const noActiveLine = EditorView.theme({
    '.cm-activeLine': { backgroundColor: 'transparent' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent' }
  })

  // The completion popup in the app's own colours, like the menu the plain inputs share.
  const completionLook = EditorView.theme({
    '.cm-tooltip.cm-tooltip-autocomplete': {
      backgroundColor: 'var(--color-panel)',
      border: '1px solid var(--color-line)',
      borderRadius: '8px',
      padding: '4px'
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
      borderRadius: '6px',
      padding: '4px 8px',
      color: 'var(--color-fg)'
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: 'color-mix(in srgb, var(--color-accent) 15%, transparent)',
      color: 'var(--color-fg)'
    },
    '.cm-completionDetail': { color: 'var(--color-fg-muted)', fontFamily: 'var(--font-sans)' },
    '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--color-accent)' }
  })

  const themeCompartment = new Compartment()

  /*
   * Token colours come from the theme's own variables rather than a fixed editor palette, so a
   * body reads in the colours of the theme around it. JSON maps onto the method colours every
   * theme already tunes for contrast on its panels: keys like POST, strings like GET, numbers
   * like PUT, literals like PATCH.
   */
  const highlight = HighlightStyle.define([
    { tag: tags.propertyName, color: 'var(--color-verb-post)' },
    { tag: [tags.string, tags.special(tags.string)], color: 'var(--color-verb-get)' },
    { tag: tags.number, color: 'var(--color-verb-put)' },
    { tag: [tags.bool, tags.null, tags.atom, tags.keyword], color: 'var(--color-verb-patch)' },
    {
      tag: [tags.punctuation, tags.separator, tags.bracket, tags.squareBracket, tags.brace],
      color: 'var(--color-fg-muted)'
    },
    { tag: tags.comment, color: 'var(--color-fg-faint)', fontStyle: 'italic' },
    { tag: tags.invalid, color: 'var(--color-danger)' }
  ])

  const tint = (variable: string, percent: number): string =>
    `color-mix(in srgb, var(${variable}) ${percent}%, transparent)`

  /**
   * The editor's chrome in the theme's colours. Everything but `dark` is a CSS variable, so the
   * colours follow a theme change by themselves; the compartment is reconfigured only so
   * CodeMirror's own defaults (search panel, scrollbars) pick the matching light or dark base.
   */
  function themeLayer(): Extension {
    return EditorView.theme(
      {
        '&': { color: 'var(--color-fg)' },
        '.cm-content': { caretColor: 'var(--color-accent)' },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-accent)' },
        '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
          { backgroundColor: tint('--color-accent', 26) },
        '.cm-gutters': { color: 'var(--color-fg-faint)' },
        '.cm-activeLine': { backgroundColor: tint('--color-fg', 4) },
        '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--color-fg-muted)' },
        '&.cm-focused .cm-matchingBracket': { backgroundColor: tint('--color-accent', 22), outline: 'none' },
        '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: tint('--color-danger', 22), outline: 'none' },
        '.cm-selectionMatch': { backgroundColor: tint('--color-accent', 14) },
        '.cm-searchMatch': {
          backgroundColor: tint('--color-warning', 22),
          outline: `1px solid ${tint('--color-warning', 45)}`
        },
        '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: tint('--color-accent', 32) },
        '.cm-foldPlaceholder': {
          backgroundColor: 'transparent',
          border: '1px solid var(--color-line)',
          color: 'var(--color-fg-muted)'
        },
        '.cm-panels': { backgroundColor: 'var(--color-panel)', color: 'var(--color-fg)' },
        '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--color-line)' },
        '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--color-line)' },
        '.cm-textfield': {
          backgroundColor: 'var(--color-base)',
          border: '1px solid var(--color-line)',
          borderRadius: '6px',
          color: 'var(--color-fg)'
        },
        '.cm-button': {
          backgroundImage: 'none',
          backgroundColor: 'var(--color-base)',
          border: '1px solid var(--color-line)',
          borderRadius: '6px',
          color: 'var(--color-fg)'
        },
        '.cm-tooltip': {
          backgroundColor: 'var(--color-panel)',
          border: '1px solid var(--color-line)',
          borderRadius: '8px',
          color: 'var(--color-fg)'
        },
        '.cm-diagnostic-error': { borderLeftColor: 'var(--color-danger)' },
        '.cm-diagnostic-warning': { borderLeftColor: 'var(--color-warning)' }
      },
      { dark: isDark() }
    )
  }

  /**
   * Names for an open `{{` on the cursor's line. basicSetup already runs the completion UI;
   * this only supplies a source, and CodeMirror filters it as the name is typed.
   */
  function variableSource(context: CompletionContext): CompletionResult | null {
    const line = context.state.doc.lineAt(context.pos)
    const placeholder = openPlaceholder(line.text, context.pos - line.from)
    if (!placeholder) {
      return null
    }
    const options: Completion[] = currentOptions().map((option) => ({
      label: option.name,
      detail: option.source,
      info: option.value,
      type: 'variable',
      apply: (view, _completion, from) => {
        const at = view.state.doc.lineAt(from)
        const open = openPlaceholder(at.text, view.state.selection.main.head - at.from)
        if (!open) {
          return
        }
        const done = applyCompletion(at.text, open, option.name)
        view.dispatch({
          changes: { from: at.from, to: at.to, insert: done.text },
          selection: { anchor: at.from + done.cursor },
          userEvent: 'input.complete'
        })
      }
    }))
    return { from: line.from + placeholder.from, options, validFor: /^[\w.-]*$/ }
  }

  function extensions(): Extension[] {
    const list: Extension[] = [
      basicSetup,
      appearance,
      syntaxHighlighting(highlight),
      themeCompartment.of(themeLayer()),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': label }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          current = update.state.doc.toString()
          value = current
        }
      })
    ]
    if (language === 'json') {
      list.push(json())
      // A read-only view has nothing to lint: a response that does not parse is shown raw
      // with its own warning, so the linter would only re-parse a large body to find nothing.
      if (!readonly) {
        list.push(linter(jsonParseLinter()))
      }
    }
    if (variables && !readonly) {
      list.push(
        EditorState.languageData.of(() => [{ autocomplete: variableSource }]),
        Prec.highest(completionLook)
      )
    }
    if (readonly) {
      // A response has no cursor, so an active-line band would mark a line for no reason.
      list.push(EditorState.readOnly.of(true), Prec.highest(noActiveLine))
    }
    return list
  }

  onMount(() => {
    current = value
    view = new EditorView({
      parent: host,
      state: EditorState.create({ doc: current, extensions: extensions() })
    })
    return () => view?.destroy()
  })

  // Reflect a theme change without losing the document or the cursor.
  $effect(() => {
    theme.resolved
    view?.dispatch({ effects: themeCompartment.reconfigure(themeLayer()) })
  })

  // Reflect changes made from outside the editor, such as a body mode reset. The equality
  // guard stops the update listener and this effect from ping-ponging.
  $effect(() => {
    const next = value
    if (view && next !== current) {
      // A streamed body only grows: append the new tail rather than rebuilding the document
      // from scratch on every chunk.
      const changes =
        current.length > 0 && next.startsWith(current)
          ? { from: view.state.doc.length, insert: next.slice(current.length) }
          : { from: 0, to: view.state.doc.length, insert: next }
      current = next
      view.dispatch({ changes })
    }
  })
</script>

<div bind:this={host} class="h-full overflow-hidden {pad}"></div>
