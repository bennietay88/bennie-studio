import { useAuth } from "../contexts/AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";
import { WebsiteRenderer } from "./WebsiteRenderer";

export default function AccountWebsitePreview() {
  const { profile } = useAuth();
  const businessId = profile?.businessId;
  return (
    <ProtectedRoute allowedRoles={["business_admin", "staff", "client"]}>
      {businessId && <WebsiteRenderer key={businessId} businessIdOverride={businessId} isAccountPreview enableRealtime={false} />}
    </ProtectedRoute>
  );
}
