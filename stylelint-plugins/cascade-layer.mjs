import stylelint from 'stylelint';

const ruleName = 'tusch/in-cascade-layer';
const messages = stylelint.utils.ruleMessages(ruleName, {
	rejected: (what) => `Unexpected ${what} outside @layer: every rule sits in a cascade layer`,
});

// At-rules that hold declarations themselves, so they need a layer as rules do.
const DECLARATION_BLOCKS = new Set(['font-face', 'page', 'property', 'counter-style']);

const inLayer = (node) => {
	for (let parent = node.parent; parent; parent = parent.parent) {
		if (parent.type === 'atrule' && parent.name.toLowerCase() === 'layer') {
			return true;
		}
	}
	return false;
};

// An unlayered rule beats every layered one, which would undo the order of the layers
// (docs/rules/styling.md, "Files and layers").
const ruleFunction = (primary) => (root, result) => {
	if (!primary) {
		return;
	}
	root.walk((node) => {
		const blocks =
			node.type === 'rule' ||
			(node.type === 'atrule' && DECLARATION_BLOCKS.has(node.name.toLowerCase()));
		if (!blocks || inLayer(node)) {
			return;
		}
		stylelint.utils.report({
			ruleName,
			result,
			node,
			message: messages.rejected(node.type === 'rule' ? `"${node.selector}"` : `@${node.name}`),
		});
	});
};
ruleFunction.ruleName = ruleName;
ruleFunction.messages = messages;

export default stylelint.createPlugin(ruleName, ruleFunction);
