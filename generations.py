"""Generation offsets along shortest recorded kinship routes."""
from collections import defaultdict, deque


def annotate(people, families, root_ref):
    root = next(k for k,p in people.items() if p['ref'] == root_ref)
    edges = defaultdict(set)
    for f in families:
        if not f['partners']:
            for child in f['children']:
                edges[child].update((sibling, 0) for sibling in f['children']
                                    if sibling != child)
        for p in f['partners']:
            for c in f['children']:
                edges[c].add((p, 1))
                edges[p].add((c, -1))
            for q in f['partners']:
                if p != q:
                    edges[p].add((q, 0))
    queue = deque([root])
    depth = {root: 0}
    offsets = defaultdict(set)
    offsets[root].add(0)
    while queue:
        k = queue.popleft()
        for q,delta in edges[k]:
            if q not in depth:
                depth[q] = depth[k]+1
                queue.append(q)
            if depth[q] == depth[k]+1:
                offsets[q].update(n+delta for n in offsets[k])

    # Prefer direct descent, retaining all depths in a collapsed pedigree.
    from graphlib import TopologicalSorter
    children = {k:{q for q,d in edges[k] if d == -1} for k in people}
    order = list(TopologicalSorter(children).static_order())
    for direction, sequence in [(1, order), (-1, reversed(order))]:
        direct = defaultdict(set)
        direct[root].add(0)
        for k in sequence:
            if not direct[k]:
                continue
            offsets[k] = direct[k]
            for q,d in edges[k]:
                if d == direction:
                    direct[q].update(n+d for n in direct[k])
    for k,p in people.items():
        nums = sorted(offsets[k])
        def word(n):
            if n == 0:
                return 'Same generation'
            return f"{abs(n)} generation{'s' if abs(n)!=1 else ''} {'above' if n>0 else 'below'}"
        detail = ' or '.join(word(n) for n in nums) or 'No recorded route'
        short = ' / '.join(('↑' if n>0 else '↓' if n<0 else '')+str(abs(n)) for n in nums)
        badge = ('Gen '+short if short else 'Gen unknown')
        if k == root:
            badge, detail = 'Root · 0', 'Tree root'
        p['generation'] = [badge, detail+' · '+people[root]['name']]
