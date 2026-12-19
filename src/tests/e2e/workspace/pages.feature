Feature: Pages in the storyboard

  @REQ-496-1
  Scenario: A new comic has one panel per page
    Given I made a comic from the article "https://example.com/article"
    Then every page's layout is "1 panel"
    And every page holds one panel

  @REQ-593-3
  Scenario: Moving a panel into a full slot swaps the two
    Given I made a comic from the article "https://example.com/article"
    When I move panel 1 to "Page 3, slot 1"
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-4
  Scenario: Moved panels stay where I put them after a reload
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 1 to "Page 3, slot 1"
    When I reload the comic page
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-5
  Scenario: Move a panel to a page's tray
    Given I made a comic from the article "https://example.com/article"
    When I move panel 3 to "Page 1, not in comic"
    Then page 1 holds panel 1, with the panel that was 3 in its "Not in comic" tray
    And page 3 has no panels

  @REQ-593-6
  Scenario: Move a panel from the tray into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I move the panel in page 1's tray to "Page 3, slot 1"
    Then page 3 holds it again and page 1's tray is empty

  # A comic of 3 panels: the ticket's page numbers (page 4, "2 pages") are those of three pages.
  @REQ-593-7
  Scenario: Add an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I press "Add page"
    Then page 4's layout is "1 panel" and it has no panels
    And I can move a panel to "Page 4, slot 1"

  @REQ-593-8
  Scenario: Delete an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I delete page 3 and confirm
    Then the comic has 2 pages
    And "Delete page" is disabled for pages 1 and 2, which hold panels

  @REQ-593-10
  Scenario: A new panel after a full page gets a page of its own
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 and leave the instruction empty
    Then page 2 holds only the new panel and its layout is "1 panel"
    And page 3 holds the panel that was 2

  @REQ-593-11
  Scenario: A comic saved before pages held their own panels keeps its pages
    Given I have a comic saved before pages held their own panels, with page 1's layout "2 stacked"
    When I open its comic page
    Then page 1 holds panels 1 and 2 and page 2 holds panel 3

  @REQ-594-1
  Scenario: Each page shows its grid with its panels' thumbnails
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open its comic page
    Then the storyboard shows pages 1, 2 and 3, each a grid of one slot holding its panel's thumbnail
    And selecting a thumbnail shows that panel on the stage

  @REQ-374-1
  Scenario: A comic with no panels can get its first panel from the storyboard
    Given I made a comic from the article "https://example.com/article"
    And I deleted all its panels
    Then the storyboard says "No panels yet." with an "Add panel" button, and no pages
    When I press "Add panel" in the storyboard and add it with the instruction "The cat steals the map"
    Then the new panel shows on page 1 in the storyboard, and "No panels yet." and its button are gone, also after a reload

  @REQ-496-2
  Scenario: Choosing a layout keeps each page's panels
    Given I made a comic from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 holds panel 1 and an empty slot
    And page 2 holds panel 2

  @REQ-593-1
  Scenario: A layout with fewer slots puts the extra panels in the tray
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 2 to "Page 1, slot 2"
    When I set page 1's layout to "1 panel" and save the pages
    Then page 1 holds panel 1, with panel 2 in its "Not in comic" tray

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
    Then page 1 holds panel 1 and the new panel

  @REQ-594-2
  Scenario: A page's grid has the shape of its layout, as on a wide screen
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1's grid shows panel 1's thumbnail and "Empty" side by side
    When I set page 1's layout to "2 stacked" and save the pages
    Then page 1's grid shows panel 1's thumbnail above "Empty"

  @REQ-594-3
  Scenario: The grid changes only when I save the page
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode and choose "2 side by side" as its layout without saving
    Then the canvas shows the new layout, and the Save bar says the layout isn't saved
    And page 1's grid in the storyboard still shows one slot
    When I press "Discard"
    Then page 1's layout is still "1 panel"

  @REQ-594-4
  Scenario: Each thumbnail lets me move its panel
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    And I moved panel 3 to "Page 1, slot 2"
    When I open its comic page
    Then page 1's thumbnails are panels 1 and 3, in slot order, each with a "Move to…" menu that lists every page, slot and tray

  @REQ-595-1
  Scenario Outline: Each image format offers the layouts its images fit
    Given I made a comic in "<format>" format from the article "https://example.com/article"
    When I open page 1 in page edit mode
    Then its layout picker offers <layouts>, in that order

    Examples:
      | format                 | layouts                                                                         |
      | Portrait only          | "1 panel", "2 side by side" and "4 in a grid"                                   |
      | Landscape only         | "1 panel" and "2 stacked"                                                       |
      | Portrait and landscape | "1 panel", "2 stacked", "2 side by side", "1 big and 2 small" and "4 in a grid" |

  @REQ-595-2
  Scenario: A page keeps a layout that no longer fits its image format, with a warning
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I save "Portrait only" as its image format and reload the page
    Then page 1's layout is still "2 stacked", with a warning icon and "This layout doesn't fit portrait-only images"
    And page 2 has no warning

  @REQ-595-3
  Scenario: Picking a layout that fits removes the note
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    And I saved "Portrait only" as its image format
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 has no note and its layout no longer offers "2 stacked"

  @REQ-713-1
  Scenario: Drag a panel into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I drag panel 3 onto "Page 1, slot 2"
    Then page 1 holds the panels that were 1 and 3
    And page 3 has no panels

  @REQ-713-2
  Scenario: Dragging a panel onto a full slot swaps the two
    Given I made a comic from the article "https://example.com/article"
    When I drag panel 1 onto "Page 3, slot 1"
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-713-3
  Scenario: Drag a panel to a page's tray
    Given I made a comic from the article "https://example.com/article"
    When I drag panel 3 onto "Page 1, not in comic"
    Then page 1 holds panel 1, with the panel that was 3 in its "Not in comic" tray
    And page 3 has no panels

  @REQ-713-4
  Scenario: Drag a panel from the tray into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I drag the panel in page 1's tray onto "Page 3, slot 1"
    Then page 3 holds it again and page 1's tray is empty

  @REQ-713-5
  Scenario: The slot under a dragged panel says "Drop here"
    Given I made a comic from the article "https://example.com/article"
    When I drag panel 1 over "Page 3, slot 1" without dropping it
    Then that slot is outlined and says "Drop here"
    And no other slot or tray says "Drop here"

  @REQ-713-6
  Scenario: Dropping a panel outside a slot or tray changes nothing
    Given I made a comic from the article "https://example.com/article"
    When I drag panel 1 onto the stage and drop it there
    Then every page holds one panel, in the order they were made
    And no slot or tray says "Drop here"

  @REQ-713-7
  Scenario: On a phone, panels move only with "Move to…"
    Given I made a comic from the article "https://example.com/article"
    When I drag panel 1 onto "Page 3, slot 1" on a phone
    Then every page holds one panel, in the order they were made
    And I can still move panel 1 to "Page 3, slot 1"
