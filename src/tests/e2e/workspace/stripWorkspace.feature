Feature: A quick strip's workspace

  A quick strip has no cover, and the Reader shows none, so its workspace doesn't offer one.

  @REQ-723-1
  Scenario: A quick strip opens on its first panel, with no cover in its storyboard
    When I make a quick strip from the article "https://example.com/article"
    Then its workspace shows panel 1, and its storyboard has no "Cover"

  @REQ-723-2
  Scenario: The strip's own address still opens it
    Given I made a quick strip from the article "https://example.com/article"
    When I open the strip's own address again
    Then its workspace shows panel 1, and its storyboard has no "Cover"
