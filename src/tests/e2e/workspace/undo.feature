Feature: Undo and redo text

  @REQ-808-1
  Scenario: Undo and Redo a caption change
    Given I made a comic from the article "https://example.com/article"
    When I change panel 1's first caption to "The harbour wakes." and press "Undo" in the bottom bar
    Then panel 1's first caption is as it was, on the canvas and in the right panel
    When I press "Redo"
    Then panel 1's first caption is "The harbour wakes." again

  @REQ-808-2
  Scenario: A run of typing in one field is one step
    Given I made a comic from the article "https://example.com/article"
    When I type "Later that night" into panel 1's first caption, then select panel 2 and press "Undo"
    Then panel 1's first caption is as it was before I typed, in one step

  @REQ-808-3
  Scenario: The shortcuts undo and redo outside a text field
    Given I made a comic from the article "https://example.com/article"
    And I changed panel 1's first caption to "The harbour wakes."
    When I select the cover and press Ctrl or Cmd + Z
    Then panel 1's first caption is as it was
    When I press Ctrl or Cmd + Shift + Z
    Then it is "The harbour wakes." again

  @REQ-808-4
  Scenario: In a text field the shortcut undoes my typing only
    Given I made a comic from the article "https://example.com/article"
    And I changed panel 1's first caption to "The harbour wakes."
    When I type "Draft" in panel 2's first caption and press Ctrl or Cmd + Z there
    Then the browser undoes my typing in that field, and panel 1's caption is still "The harbour wakes."

  @REQ-808-5
  Scenario: Undo the title
    Given I made a comic from the article "https://example.com/article"
    When I rename it to "The Lost Map" in Cover and settings and press "Undo"
    Then the left panel and the cover show the old title, also after a reload

  @REQ-808-6
  Scenario: Undo ends when I close the comic
    Given I made a comic from the article "https://example.com/article"
    And I changed panel 1's first caption to "The harbour wakes."
    When I go to my library and open the comic again
    Then "Undo" and "Redo" are disabled, and panel 1's first caption is "The harbour wakes."

  @REQ-808-7
  Scenario: Undo and Redo say what they did
    Given I made a comic from the article "https://example.com/article"
    And I changed panel 1's first caption to "The harbour wakes."
    When I press "Undo"
    Then a screen reader hears "Undid: caption of panel 1" once, and "Redo" is enabled

  @REQ-1078-4
  Scenario: Undo and Redo a line of speech
    Given I made a comic from the article "https://example.com/article"
    When I change panel 2's first line to "Over here!" and press "Undo"
    Then the line is as it was, and a screen reader hears "Undid: line of panel 2"
    When I press "Redo"
    Then the line is "Over here!" again, and a screen reader hears "Redid: line of panel 2"

  @REQ-1078-5
  Scenario: Undo a scene I wrote
    Given I wrote a comic myself with a panel where "Mira unfolds an old map"
    When I change what happens to "Mira burns the map" and press "Undo"
    Then panel 1's scene is "Mira unfolds an old map" again, also after a reload
