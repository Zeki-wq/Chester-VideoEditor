export interface FontOption {
  label: string
  value: string
  custom?: boolean
}

export const BUILTIN_FONTS: FontOption[] = [
  { label: 'Inter', value: 'Inter, Segoe UI, system-ui, sans-serif' },
  { label: 'Segoe UI', value: '"Segoe UI", system-ui, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Tahoma', value: 'Tahoma, Verdana, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Calibri', value: 'Calibri, Candara, sans-serif' },
  { label: 'Candara', value: 'Candara, Calibri, sans-serif' },
  { label: 'Corbel', value: 'Corbel, Calibri, sans-serif' },
  { label: 'Century Gothic', value: '"Century Gothic", "Trebuchet MS", sans-serif' },
  { label: 'Franklin Gothic', value: '"Franklin Gothic Medium", "Arial Narrow", sans-serif' },
  { label: 'Bahnschrift', value: 'Bahnschrift, "DIN Alternate", sans-serif' },
  { label: 'Impact', value: 'Impact, Haettenschweiler, sans-serif' },
  { label: 'Comic Sans', value: '"Comic Sans MS", "Comic Sans", cursive' },
  { label: 'Georgia', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Cambria', value: 'Cambria, Georgia, serif' },
  { label: 'Constantia', value: 'Constantia, Cambria, serif' },
  { label: 'Palatino', value: '"Palatino Linotype", "Book Antiqua", serif' },
  { label: 'Garamond', value: 'Garamond, Georgia, serif' },
  { label: 'Rockwell', value: 'Rockwell, Georgia, serif' },
  { label: 'Sitka', value: '"Sitka Text", Cambria, serif' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Consolas', value: 'Consolas, "Courier New", monospace' },
  { label: 'Cascadia Code', value: '"Cascadia Code", Consolas, monospace' },
  { label: 'Segoe Print', value: '"Segoe Print", "Comic Sans MS", cursive' },
  { label: 'Segoe Script', value: '"Segoe Script", "Comic Sans MS", cursive' },
  { label: 'Gabriola', value: 'Gabriola, Georgia, serif' },
  { label: 'Ink Free', value: '"Ink Free", "Segoe Print", cursive' },
  { label: 'Ebrima', value: 'Ebrima, "Segoe UI", sans-serif' },
  { label: 'Nirmala UI', value: '"Nirmala UI", "Segoe UI", sans-serif' },
]

export function fontOptions(customFonts: Array<{ id: string; name: string; family: string }>): FontOption[] {
  return [
    ...BUILTIN_FONTS,
    ...customFonts.map((f) => ({
      label: `${f.name} (özel)`,
      value: `"${f.family}", "Segoe UI", sans-serif`,
      custom: true,
    })),
  ]
}
