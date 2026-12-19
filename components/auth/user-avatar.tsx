import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/lib/utils";

export function UserAvatar({
  name,
  image,
}: {
  name: string;
  image?: string | null;
}) {
  const initials = getInitials(name);

  return (
    <Avatar>
      {image && <AvatarImage src={image} alt={initials} />}
      <AvatarFallback className="bg-primary text-primary-foreground">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}
