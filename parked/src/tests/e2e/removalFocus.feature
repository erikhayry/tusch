Feature: Focus after a removal

  A removal takes away the button that was pressed. Focus moves to the same button on the item
  that took its place, else on the one before it, else to the list's heading, so a keyboard
  user keeps their place (WCAG 2.4.3).

  @REQ-225-1
  Scenario: Deleting a caption moves focus to the caption that took its place
    Given I made a comic from the article "https://example.com/article"
    When I delete caption 1 of panel 1
    Then focus is on the Delete button of caption 1

  @REQ-225-2
  Scenario: Deleting the last caption moves focus to the one before it, then to the heading
    Given I made a comic from the article "https://example.com/article"
    When I delete caption 2 of panel 1
    Then focus is on the Delete button of caption 1
    When I delete caption 1 of panel 1
    Then focus is on the Captions heading

  @REQ-225-3
  Scenario: Deleting a line of dialogue moves focus to the next line, and the only one to the heading
    Given I made a comic from the article "https://example.com/article"
    When I delete dialogue line 1 of panel 2
    Then focus is on the Delete button of dialogue line 1
    When I delete dialogue line 1 of panel 2
    Then focus is on the Dialogues heading

  @REQ-225-4
  Scenario: Deleting a panel on the comic's page moves focus to the panel that took its place
    Given I made a comic from the article "https://example.com/article"
    When I delete panel 1 on the comic's page
    Then focus is on the Delete button of panel 1 on the comic's page

  @REQ-225-5
  Scenario: Deleting a comic moves focus to the next comic, and the last one to the heading
    Given I made two comics from the article "https://example.com/article"
    When I delete the first comic in my library
    Then focus is on the Delete button of the comic that is left
    When I delete the first comic in my library
    Then focus is on the "Your comics" heading

  @REQ-225-6
  Scenario: Deleting the cover moves focus to "Add Cover"
    Given I made a comic from the article "https://example.com/article"
    When I delete the cover
    Then focus is on the "Add Cover" button
