/** A section's heading, with an optional line on what the section holds. */
export default function SectionHeader({ title, about }: { title: string; about?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-4xl">{title}</h2>
      {about && (
        <p className="mt-1.5" style={{ color: 'var(--color-text-secondary)' }}>
          {about}
        </p>
      )}
    </div>
  )
}
