Feature: Focus after a removal

  A removal takes away the button that was pressed. Focus moves to the same button on the item
  that took its place, else on the one before it, else to the list's heading, so a keyboard
  user keeps their place (WCAG 2.4.3).

  @REQ-225-4
  Scenario: Deleting a panel on the comic's page moves focus to the panel that took its place
    Given I made a comic from the article "https://example.com/article"
    When I delete panel 1 on the comic's page
    Then focus is on the Delete button of panel 1 on the comic's page

  @REQ-225-6
  Scenario: Deleting the cover moves focus to "Add Cover"
    Given I made a comic from the article "https://example.com/article"
    When I delete the cover
    Then focus is on the "Add Cover" button
