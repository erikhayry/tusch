Feature: Focus after a removal

  A removal takes away the button that was pressed. Focus moves to the same button on the item
  that took its place, else on the one before it, else to the list's heading, so a keyboard
  user keeps their place (WCAG 2.4.3).

  @REQ-225-6
  Scenario: Deleting the cover moves focus to "Add Cover"
    Given I made a comic from the article "https://example.com/article"
    When I delete the cover
    Then focus is on the "Add Cover" button
