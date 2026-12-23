import stylelint from 'stylelint';

const ruleName = 'tusch/max-lines';
const messages = stylelint.utils.ruleMessages(ruleName, {
	rejected: (count, max) =>
		`File has ${count} lines of code, more than ${max}: give a sub-component its own module`,
});

// Stylelint has no file-length rule. Counts as ESLint's `max-lines` does with
// `skipBlankLines` and `skipComments`, so a comment never costs anything
// (docs/rules/code-style.md, "File size").
const ruleFunction = (max) => (root, result) => {
	const code = root.source.input.css.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
		comment.replace(/[^\n]/g, ''),
	);
	const count = code.split('\n').filter((line) => line.trim() !== '').length;
	if (count > max) {
		stylelint.utils.report({
			ruleName,
			result,
			node: root,
			message: messages.rejected(count, max),
		});
	}
};
ruleFunction.ruleName = ruleName;
ruleFunction.messages = messages;

export default stylelint.createPlugin(ruleName, ruleFunction);
