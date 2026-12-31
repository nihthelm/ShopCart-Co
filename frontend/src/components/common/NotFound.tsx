import { ButtonLink, Empty } from "./ui";

const NotFound = () => (
  <>
    <title>Page not found | ShopCart Co.</title>
    <Empty title="We can't find that page" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>}>It may have moved, or the link may be wrong.</Empty>
  </>
);

export default NotFound;
