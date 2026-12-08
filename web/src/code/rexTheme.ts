import type { ThemeRegistration } from 'shiki/core'

// A Shiki theme whose colours are Rex's terminal colours as CSS variables, so a theme change
// in Rex recolours code without highlighting it again. The scopes follow the Doop design:
// keywords magenta, strings green, functions and types blue, numbers yellow, comments faint.

const tt = (n: number) => `var(--super-tt-${n})`

export const rexTheme: ThemeRegistration = {
  name: 'rex',
  type: 'dark',
  colors: {
    'editor.foreground': 'var(--super-tt-fg)',
    'editor.background': 'transparent',
  },
  tokenColors: [
    {
      scope: ['comment', 'punctuation.definition.comment', 'string.comment'],
      settings: { foreground: 'rgb(var(--super-text-tertiary))', fontStyle: 'italic' },
    },
    {
      scope: ['keyword', 'storage', 'storage.type', 'storage.modifier', 'keyword.operator.new', 'keyword.operator.expression'],
      settings: { foreground: tt(5) },
    },
    { scope: ['keyword.operator', 'punctuation'], settings: { foreground: 'var(--super-tt-fg)' } },
    { scope: ['string', 'punctuation.definition.string', 'markup.inline.raw'], settings: { foreground: tt(2) } },
    { scope: ['string.regexp', 'constant.character.escape', 'constant.other.placeholder'], settings: { foreground: tt(6) } },
    {
      scope: ['constant.numeric', 'constant.language', 'constant.character', 'support.constant', 'variable.other.constant.enum'],
      settings: { foreground: tt(3) },
    },
    {
      scope: [
        'entity.name.function',
        'support.function',
        'meta.function-call.generic',
        'entity.name.type',
        'entity.name.class',
        'entity.name.struct',
        'entity.name.enum',
        'entity.name.interface',
        'entity.other.inherited-class',
        'support.type',
        'support.class',
        'entity.name.tag',
      ],
      settings: { foreground: tt(4) },
    },
    { scope: ['entity.other.attribute-name', 'support.type.property-name', 'meta.object-literal.key'], settings: { foreground: tt(6) } },
    { scope: ['variable.language', 'entity.name.namespace'], settings: { foreground: tt(5) } },
    { scope: ['markup.heading', 'entity.name.section'], settings: { foreground: tt(4), fontStyle: 'bold' } },
    { scope: ['markup.bold'], settings: { fontStyle: 'bold' } },
    { scope: ['markup.italic'], settings: { fontStyle: 'italic' } },
    { scope: ['markup.underline.link', 'string.other.link'], settings: { foreground: tt(6) } },
    { scope: ['markup.inserted'], settings: { foreground: tt(2) } },
    { scope: ['markup.deleted', 'invalid'], settings: { foreground: tt(1) } },
  ],
}
