import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"
import { Button as ArcButton, type ButtonSize as ArcSize, type ButtonVariant as ArcVariant } from "@/components/arc/button/button"
import arc from "@/components/arc/button/button.module.css"

/*
 * Botón de la app sobre el Button de Arc (uiarc.dev): pulsación con muelle, estado `loading` y cambio de etiqueta animado.
 * Mantiene la API shadcn de siempre (variant, size, asChild) para no tocar las llamadas.
 * Los estilos base viven en el CSS module de Arc (capa `components`); aquí solo se ajustan tamaños y variantes extra
 * con utilidades de Tailwind, que ganan a esa capa.
 */

const arcVariant: Record<ButtonVariantName, ArcVariant> = {
  default: "primary",
  outline: "secondary",
  secondary: "secondary",
  ghost: "ghost",
  destructive: "danger",
  link: "ghost",
}

const arcSize: Record<ButtonSizeName, ArcSize> = {
  default: "sm",
  xs: "sm",
  sm: "sm",
  lg: "md",
  icon: "sm",
  "icon-xs": "sm",
  "icon-sm": "sm",
  "icon-lg": "md",
}

const buttonVariants = cva(
  "group/button shrink-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "",
        outline: "",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
        ghost: "",
        destructive: "",
        link: "h-auto min-h-0 border-transparent bg-transparent px-0 text-primary underline-offset-4 hover:bg-transparent hover:text-primary hover:underline active:bg-transparent",
      },
      size: {
        default: "h-8 pointer-coarse:min-h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 min-h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 min-h-7 pointer-coarse:min-h-11 gap-1 px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 pointer-coarse:min-h-11 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        icon: "size-8 min-h-8 px-0 pointer-coarse:size-11",
        "icon-xs": "size-6 min-h-6 px-0 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 min-h-7 px-0 pointer-coarse:size-11",
        "icon-lg": "size-9 min-h-9 px-0 pointer-coarse:size-11",
      },
    },
    // En pantallas táctiles los botones miden al menos 44 px; los enlaces en línea no.
    compoundVariants: [{ variant: "link", className: "pointer-coarse:min-h-0" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonVariantName = NonNullable<VariantProps<typeof buttonVariants>["variant"]>
type ButtonSizeName = NonNullable<VariantProps<typeof buttonVariants>["size"]>

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Spinner de Arc; el botón sigue enfocable pero ignora las pulsaciones. */
    loading?: boolean
  }

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading,
  ...props
}: ButtonProps) {
  const v = variant ?? "default"
  const s = size ?? "default"
  const extra = buttonVariants({ variant: v, size: s })
  const data = { "data-slot": "button", "data-variant": v, "data-size": s }

  // Arc no tiene asChild: un enlace (Slot) recibe las mismas clases, sin la animación de pulsación.
  if (asChild) {
    return (
      <Slot.Root
        {...data}
        className={cn(arc.button, arc[arcVariant[v]], arc[arcSize[s]], extra, className)}
        {...props}
      />
    )
  }

  const { onAnimationStart: _a, onDrag: _d, onDragStart: _ds, onDragEnd: _de, ...rest } = props
  return (
    <ArcButton
      {...data}
      variant={arcVariant[v]}
      size={arcSize[s]}
      loading={loading}
      className={cn(extra, className)}
      {...rest}
    />
  )
}

export { Button, buttonVariants }
