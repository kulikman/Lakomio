export default function CabinetLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): React.ReactElement {
  return (
    <div data-workspace="seller" className="flex-1">
      {children}
    </div>
  );
}
