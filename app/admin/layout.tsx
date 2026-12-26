import AdminGuard from "@/components/AdminGuard";
import AdminNav from "@/components/AdminNav";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AdminGuard>
      <div className="space-y-6">
        <AdminNav />
        {children}
      </div>
    </AdminGuard>
  );
}
