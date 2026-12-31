import { allPosts } from "content-collections";
import type { Metadata } from "next";
import Link from "next/link";
import { RiseText } from "@/components/home/rise";
import PageShell from "@/components/page-shell";
import { normalizePage, paginate } from "@/lib/pagination";
import { formatDate } from "@/lib/utils";

const description = "Notes from building things.";

export const metadata: Metadata = {
  title: "Blog, Vivek Anand",
  description,
  openGraph: { title: "Blog, Vivek Anand", description, images: "/opengraph-image.png" },
  twitter: { card: "summary_large_image", title: "Blog, Vivek Anand", description, images: "/opengraph-image.png" },
};

const PAGE_SIZE = 5;

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const posts = [...allPosts].sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
  const { items, pagination } = paginate(posts, {
    page: normalizePage(page, Math.ceil(posts.length / PAGE_SIZE)),
    pageSize: PAGE_SIZE,
  });

  return (
    <PageShell>
      <RiseText as="h1" text="Blog" />
      {items.length === 0 && <p className="body">Nothing written yet. Soon.</p>}
      <ul className="posts">
        {items.map((post) => (
          <li key={post._meta.path}>
            <Link href={`/blog/${post._meta.path.replace(/\.mdx$/, "")}`}>
              <b>{post.title}</b>
              <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
            </Link>
          </li>
        ))}
      </ul>
      {pagination.totalPages > 1 && (
        <nav className="posts-nav" aria-label="Blog pages">
          {pagination.hasPreviousPage && (
            <Link className="btn btn-quiet" href={`/blog?page=${pagination.page - 1}`}>
              Newer
            </Link>
          )}
          {pagination.hasNextPage && (
            <Link className="btn btn-quiet" href={`/blog?page=${pagination.page + 1}`}>
              Older
            </Link>
          )}
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </nav>
      )}
    </PageShell>
  );
}
