import { LegalPage } from "@/components/site/LegalPage";
import { getContent } from "@/lib/content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "Allergens, Pricing & Notices", description: "Allergen information, pricing, photography and third-party service notices for A1 Family.", path: "/notices" });

export default async function NoticesPage() {
  const n = await getContent("notices");
  return (
    <LegalPage title="Allergens, pricing & other notices" updated="10 December 2026">
      <h2>Allergens and dietary requirements</h2>
      <p>{n?.allergen}</p>
      <h2>Halal status and dietary certification</h2>
      <p>{n?.halal}</p>
      <h2>Prices, GST and promotions</h2>
      <p>{n?.pricing}</p>
      <h2>Food photography and descriptions</h2>
      <p>{n?.photography}</p>
      <h2>Cookies and analytics</h2>
      <p>This website does not use advertising or tracking cookies. With your permission, it records anonymous interactions (such as which dishes are viewed) without cookies. See the Privacy Policy for details.</p>
      <h2>Google Maps and other third-party services</h2>
      <p>Maps and directions are provided by Google. Social links lead to Instagram and Facebook. These services are governed by their own terms and privacy policies.</p>
      <h2>Copyright</h2>
      <p>© {new Date().getFullYear()} A1 Family Ayam Goreng &amp; Western Food. The name, chick logo and content on this site may not be reused without permission.</p>
    </LegalPage>
  );
}
