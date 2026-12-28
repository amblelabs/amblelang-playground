export const examples = [
  {
    id: 'getting-started',
    title: 'Getting started',
    description: 'Variables, functions and output',
    category: 'BASICS',
    source: `const greet = func(name, {
    return "Hello, " + name + "!";
});

print_line(greet("world"));`
  },
  {
    id: 'variables',
    title: 'Variables',
    description: 'var, let and const',
    category: 'BASICS',
    source: `const base = 12;
let total = base * 2;
var executions = 1;

total = total + 5;

print_line("total =", total);
print_line("executions =", executions);
total`
  },
  {
    id: 'conditionals',
    title: 'Conditionals',
    description: 'if statements and ternaries',
    category: 'BASICS',
    source: `const temperature = 24;
const description = temperature > 20
    ? "warm"
    : "cool";

if (temperature > 25) {
    print_line("It's hot.");
} else {
    print_line("It's", description + ".");
}`
  },
  {
    id: 'functions',
    title: 'Functions',
    description: 'Function values and recursion',
    category: 'FUNCTIONS',
    source: `const factorial = func(n, {
    return n <= 1 ? 1 : n * factorial(n - 1);
});

print_line("5! =", factorial(5));
print_line("10! =", factorial(10));`
  },
  {
    id: 'loops',
    title: 'Loops & arrays',
    description: 'for_each, break and continue',
    category: 'COLLECTIONS',
    source: `const values = [1, 2, 3, 4, 5];
let total = 0;

for_each(value, values, {
    if (value == 3) {
        continue;
    }
    total = total + value;
});

print_line("sum without 3 =", total);
total`
  },
  {
    id: 'dictionaries',
    title: 'Dictionaries',
    description: 'Objects, members and indexing',
    category: 'COLLECTIONS',
    source: `const user = {
    name: "Ada",
    language: "Amblelang",
    year: 1843
};

print_line(user.name);
print_line(user["language"]);

user.year`
  },
  {
    id: 'math',
    title: 'Math library',
    description: 'Built-in math functions',
    category: 'LIBRARIES',
    source: `print_line("π =", math.pi);
print_line("sin(30°) =", math.sin(math.deg2rad(30)));
print_line("cos(60°) =", math.cos(math.deg2rad(60)));

math.clamp(42, 0, 10)`
  }
];
