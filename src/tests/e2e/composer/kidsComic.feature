Feature: Starting a kids comic

  A kids comic is a fourth kind of comic: the child writes every word and the AI only draws
  (docs/v2/ux-proposal.md, "Kids mode"). It starts from one short form with three questions.

  @REQ-754-1
  Scenario: "Kids comic" asks three questions, with six styles
    When I open the "Create New Comic" page and choose "Kids comic"
    Then the form asks "What's your comic called?", "Pick a style" and "Who is in your story?"
    And the styles are "Watercolour storybook", "Crayon drawing", "Pixel art", "Anime", "Pencil sketch" and "Pop art"
    And it has no URL, story, number of panels, instructions or image format field

  @REQ-754-2
  Scenario: A kids comic starts at its first panel, without a key
    Given I have not saved an OpenAI key
    When I start a kids comic titled "The Brave Cat" in "Crayon drawing" with these characters:
      | name | look                                 |
      | Mira | Curly red hair and a yellow raincoat |
      | Cat  | A small black cat with a white tail  |
    Then its first panel opens
    And the stored comic is a portrait kids comic with one empty panel and those characters

  @REQ-754-3
  Scenario: A kids comic needs a title, and each character a name and a look
    When I choose "Kids comic", add a second character and press "Start writing" with every field empty
    Then "What's your comic called?" says "Give your comic a name" and has focus
    And each character's "Name" says "Write their name" and "What do they look like?" says "Write what they look like"
    And no comic is made

  @REQ-754-4
  Scenario: A kids comic's tile carries a "Kids" badge
    Given I started a kids comic titled "The Brave Cat"
    When I go to my library
    Then the tile "The Brave Cat" carries a "Kids" badge

  @REQ-792-1
  Scenario: Start writing says what is missing
    When I open the "Create New Comic" page and choose "Kids comic"
    Then "Start writing" looks dimmed, with "Fill in the title and one character to start." above it
    When I fill in "What's your comic called?" and one character's "Name" and "What do they look like?"
    Then "Start writing" no longer looks dimmed and the line is gone
