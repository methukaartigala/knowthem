export function Avatar({ name, photo, size = 48 }: { name: string; photo?: string; size?: number }) {
  const style = { width: size, height: size }
  if (photo) return <img src={photo} alt="" style={style} className="shrink-0 rounded-full object-cover" />
  return (
    <span style={{ ...style, fontSize: size / 2.4 }} aria-hidden className="flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
