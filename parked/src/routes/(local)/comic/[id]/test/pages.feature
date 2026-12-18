Feature: Pages

  @REQ-496-2
  Scenario: Choosing a layout keeps each page's panels
    Given I made a comic from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 holds panel 1 and an empty slot
    And page 2 holds panel 2

  @REQ-593-1
  Scenario: A layout with fewer slots puts the extra panels on the side
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 2 to "Page 1, slot 2"
    When I set page 1's layout to "1 panel" and save the pages
    Then page 1 holds panel 1, with panel 2 on the side

  @REQ-496-3
  Scenario: A page's layout is kept after a reload
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I reload the comic page
    Then page 1's layout is "2 stacked"

  @REQ-593-2
  Scenario: Move a panel into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I move panel 3 to "Page 1, slot 2"
    Then page 1 holds the panels that were 1 and 3
    And page 3 has no panels

  # A comic of 3 panels: the ticket's page numbers (page 4, "2 pages") are those of three pages.
  @REQ-496-4
  Scenario: Deleting a panel leaves its slot empty
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 3 to "Page 1, slot 2"
    When I delete panel 1
    Then page 1's first slot is empty and its second still holds the panel that was 3

  @REQ-593-9
  Scenario: A new panel goes into the next empty slot of its page
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I add a panel after panel 1 and leave the instruction empty
    And I go back to the comic page
    Then page 1 holds panel 1 and the new panel

  @REQ-594-2
  Scenario: A page's grid has the shape of its layout, as on a wide screen
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1's grid shows panel 1's thumbnail and "Empty" side by side
    When I set page 1's layout to "2 stacked" and save the pages
    Then page 1's grid shows panel 1's thumbnail above "Empty"

  @REQ-594-3
  Scenario: The grid changes only when I save the pages
    Given I made a comic from the article "https://example.com/article"
    When I choose "2 side by side" as page 1's layout without saving
    Then page 1's grid still shows one cell

  @REQ-594-4
  Scenario: Under each page, a row per panel lets me move or delete it
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 3 to "Page 1, slot 2"
    When I open its comic page
    Then under page 1 are rows for panels 1 and 3, in slot order, each with its number, title, "Move panel n to" and "Delete panel n"

  @REQ-595-1
  Scenario Outline: Each image format offers the layouts its images fit
    Given I made a comic in "<format>" format from the article "https://example.com/article"
    When I open its comic page
    Then each page's layout offers <layouts>, in that order

    Examples:
      | format                 | layouts                                                                          |
      | Portrait only          | "1 panel", "2 side by side" and "4 in a grid"                                    |
      | Landscape only         | "1 panel" and "2 stacked"                                                        |
      | Portrait and landscape | "1 panel", "2 stacked", "2 side by side", "1 big and 2 small" and "4 in a grid" |

  @REQ-595-2
  Scenario: A page keeps a layout that no longer fits its image format, with a note
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I save "Portrait only" as its image format and reload the page
    Then page 1's layout is still "2 stacked" and it says "This layout doesn't fit the image format. Pick another and save the pages."
    And page 2 has no such note

  @REQ-595-3
  Scenario: Picking a layout that fits removes the note
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    And I saved "Portrait only" as its image format
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 has no note and its layout no longer offers "2 stacked"
