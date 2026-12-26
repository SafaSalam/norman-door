import { PRINCIPLES } from "@/lib/principles";

export default function Home() {
  return (
    <main>
      <h1>Norman Door</h1>
      <p>
        An evaluator that will score live web interfaces against Don Norman&rsquo;s design
        principles. It is in development and cannot evaluate pages yet.
      </p>
      <h2>What it will ask of an interface</h2>
      <dl>
        {PRINCIPLES.map((principle) => (
          <div key={principle.id}>
            <dt>{principle.name}</dt>
            <dd>{principle.question}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
